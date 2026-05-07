/**
 * exportSource.ts
 *
 * Client-side ZIP export of all project source files.
 * Uses a minimal pure-TypeScript ZIP builder (STORE mode, no compression).
 * No external dependencies required.
 */

// ── Minimal ZIP builder (STORE, no compression) ───────────────────────────

function crc32(data: Uint8Array): number {
  const table = CRC32_TABLE;
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = (crc >>> 8) ^ table[(crc ^ data[i]) & 0xff];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const CRC32_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c;
  }
  return t;
})();

function writeUint16LE(view: DataView, offset: number, val: number) {
  view.setUint16(offset, val, true);
}
function writeUint32LE(view: DataView, offset: number, val: number) {
  view.setUint32(offset, val, true);
}

interface ZipEntry {
  name: Uint8Array;
  data: Uint8Array;
  crc: number;
  offset: number;
}

function buildZip(files: { name: string; content: string }[]): Uint8Array {
  const enc = new TextEncoder();
  const entries: ZipEntry[] = [];
  const localParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const name = enc.encode(file.name);
    const data = enc.encode(file.content);
    const crc = crc32(data);

    // Local file header: 30 bytes + name + data
    const lhBuf = new ArrayBuffer(30);
    const lh = new DataView(lhBuf);
    writeUint32LE(lh, 0, 0x04034b50); // signature
    writeUint16LE(lh, 4, 20); // version needed
    writeUint16LE(lh, 6, 0); // flags
    writeUint16LE(lh, 8, 0); // compression: STORE
    writeUint16LE(lh, 10, 0); // mod time
    writeUint16LE(lh, 12, 0); // mod date
    writeUint32LE(lh, 14, crc);
    writeUint32LE(lh, 18, data.length); // compressed size
    writeUint32LE(lh, 22, data.length); // uncompressed size
    writeUint16LE(lh, 26, name.length);
    writeUint16LE(lh, 28, 0); // extra length

    const local = new Uint8Array(30 + name.length + data.length);
    local.set(new Uint8Array(lhBuf), 0);
    local.set(name, 30);
    local.set(data, 30 + name.length);
    localParts.push(local);

    entries.push({ name, data, crc, offset });
    offset += local.length;
  }

  // Central directory
  const cdParts: Uint8Array[] = [];
  for (const entry of entries) {
    const cdhBuf = new ArrayBuffer(46);
    const cdh = new DataView(cdhBuf);
    writeUint32LE(cdh, 0, 0x02014b50); // signature
    writeUint16LE(cdh, 4, 20); // version made
    writeUint16LE(cdh, 6, 20); // version needed
    writeUint16LE(cdh, 8, 0); // flags
    writeUint16LE(cdh, 10, 0); // compression: STORE
    writeUint16LE(cdh, 12, 0); // mod time
    writeUint16LE(cdh, 14, 0); // mod date
    writeUint32LE(cdh, 16, entry.crc);
    writeUint32LE(cdh, 20, entry.data.length);
    writeUint32LE(cdh, 24, entry.data.length);
    writeUint16LE(cdh, 28, entry.name.length);
    writeUint16LE(cdh, 30, 0); // extra len
    writeUint16LE(cdh, 32, 0); // comment len
    writeUint16LE(cdh, 34, 0); // disk start
    writeUint16LE(cdh, 36, 0); // internal attr
    writeUint32LE(cdh, 38, 0); // external attr
    writeUint32LE(cdh, 42, entry.offset);

    const cdEntry = new Uint8Array(46 + entry.name.length);
    cdEntry.set(new Uint8Array(cdhBuf), 0);
    cdEntry.set(entry.name, 46);
    cdParts.push(cdEntry);
  }

  const cdSize = cdParts.reduce((s, p) => s + p.length, 0);
  const cdOffset = offset;

  // End of central directory record
  const eocdBuf = new ArrayBuffer(22);
  const eocd = new DataView(eocdBuf);
  writeUint32LE(eocd, 0, 0x06054b50);
  writeUint16LE(eocd, 4, 0); // disk
  writeUint16LE(eocd, 6, 0); // disk with cd
  writeUint16LE(eocd, 8, entries.length);
  writeUint16LE(eocd, 10, entries.length);
  writeUint32LE(eocd, 12, cdSize);
  writeUint32LE(eocd, 16, cdOffset);
  writeUint16LE(eocd, 20, 0); // comment len

  // Concatenate everything
  const totalSize = localParts.reduce((s, p) => s + p.length, 0) + cdSize + 22;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of cdParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(new Uint8Array(eocdBuf), pos);
  return out;
}

// ── Embedded source files ──────────────────────────────────────────────────

const BACKEND_MAIN_MO = `import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Runtime "mo:core/Runtime";

actor {
  type FlightPlan = {
    id : Nat;
    name : Text;
    aircraftType : Text;
    parameters : Text; // JSON
    script : Text;
  };

  let flightPlans = Map.empty<Nat, FlightPlan>();
  var nextId : Nat = 0;

  public shared func createFlightPlan(name : Text, aircraftType : Text, parameters : Text, script : Text) : async Nat {
    let id = nextId;
    nextId += 1;
    let flightPlan : FlightPlan = { id; name; aircraftType; parameters; script };
    flightPlans.add(id, flightPlan);
    id;
  };

  public shared func updateFlightPlan(id : Nat, name : Text, aircraftType : Text, parameters : Text, script : Text) : async () {
    if (not flightPlans.containsKey(id)) {
      Runtime.trap("Flight plan does not exist.");
    };
    let flightPlan : FlightPlan = { id; name; aircraftType; parameters; script };
    flightPlans.add(id, flightPlan);
  };

  public shared func deleteFlightPlan(id : Nat) : async () {
    if (not flightPlans.containsKey(id)) {
      Runtime.trap("Flight plan does not exist.");
    };
    flightPlans.remove(id);
  };

  public query func getFlightPlan(id : Nat) : async ?FlightPlan {
    flightPlans.get(id);
  };

  public query func getAllFlightPlans() : async [FlightPlan] {
    flightPlans.values().toArray();
  };
};
`;

const MOPS_TOML = `[package]
name = "backend"
version = "0.1.0"

[build]
outputDir = "src/backend/dist"
args = ["--release"]

[canisters.backend]
main = "src/backend/main.mo"

[toolchain]
moc = "1.6.0"

[dependencies]
core = "2.2.0"
`;

const ROOT_PACKAGE_JSON = `{
  "name": "fsxpilot-flight-plan-generator",
  "type": "module",
  "engines": {
    "node": ">=18.0.0",
    "pnpm": ">=8.0.0"
  },
  "scripts": {
    "build": "cd src/frontend && pnpm install && pnpm build",
    "dev": "cd src/frontend && pnpm install && pnpm dev"
  }
}
`;

const FRONTEND_PACKAGE_JSON = `{
  "name": "fsxpilot-frontend",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit"
  },
  "devDependencies": {
    "@biomejs/biome": "^1.9.0",
    "@tailwindcss/container-queries": "^0.1.1",
    "@types/node": "^20.9.0",
    "@types/react": "~19.1.0",
    "@types/react-dom": "~19.1.0",
    "@vitejs/plugin-react": "^4.3.1",
    "autoprefixer": "^10.4.20",
    "postcss": "^8.4.41",
    "tailwindcss": "^3.4.17",
    "@tailwindcss/typography": "0.5.10",
    "tailwindcss-animate": "^1.0.7",
    "typescript": "^5.8.3",
    "vite": "^5.4.1"
  },
  "dependencies": {
    "@tanstack/react-query": "^5.24.0",
    "lucide-react": "0.511.0",
    "@radix-ui/react-slot": "^1.1.0",
    "@radix-ui/react-dialog": "^1.1.1",
    "@radix-ui/react-label": "^2.1.0",
    "@radix-ui/react-select": "^2.1.2",
    "@radix-ui/react-scroll-area": "^1.2.0",
    "@radix-ui/react-checkbox": "^1.1.1",
    "@radix-ui/react-switch": "^1.1.1",
    "@radix-ui/react-separator": "^1.1.0",
    "@radix-ui/react-accordion": "^1.1.2",
    "class-variance-authority": "^0.7.0",
    "clsx": "^2.1.1",
    "tailwind-merge": "^2.5.2",
    "sonner": "^1.7.4",
    "react": "~19.1.0",
    "react-dom": "~19.1.0",
    "motion": "^12.34.3"
  }
}
`;

const FRONTEND_VITE_CONFIG = `import { fileURLToPath, URL } from "url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    emptyOutDir: true,
    sourcemap: false,
  },
  css: {
    postcss: "./postcss.config.js",
  },
  plugins: [react()],
  resolve: {
    alias: [
      {
        find: "@",
        replacement: fileURLToPath(new URL("./src", import.meta.url)),
      },
    ],
  },
});
`;

const FRONTEND_TAILWIND_CONFIG = `/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "2rem" },
    extend: {
      colors: {
        border: "oklch(var(--border))",
        input: "oklch(var(--input))",
        ring: "oklch(var(--ring))",
        background: "oklch(var(--background))",
        foreground: "oklch(var(--foreground))",
        primary: {
          DEFAULT: "oklch(var(--primary))",
          foreground: "oklch(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "oklch(var(--secondary))",
          foreground: "oklch(var(--secondary-foreground))",
        },
        muted: {
          DEFAULT: "oklch(var(--muted))",
          foreground: "oklch(var(--muted-foreground))",
        },
        card: {
          DEFAULT: "oklch(var(--card))",
          foreground: "oklch(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "oklch(var(--popover))",
          foreground: "oklch(var(--popover-foreground))",
        },
        accent: {
          DEFAULT: "oklch(var(--accent))",
          foreground: "oklch(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "oklch(var(--destructive))",
          foreground: "oklch(var(--destructive-foreground))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"),
    require("@tailwindcss/typography"),
    require("@tailwindcss/container-queries"),
  ],
};
`;

const FRONTEND_INDEX_HTML = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>FSXPilot Flight Plan Generator</title>
    <meta name="description" content="Generate FSXPilot-compatible flight plan scripts for FSX" />
    <link rel="icon" type="image/x-icon" href="/favicon.ico" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./src/main.tsx"></script>
  </body>
</html>
`;

const FRONTEND_INDEX_CSS = `@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    --radius: 0.375rem;
    --background: 0.085 0.022 265;
    --foreground: 0.92 0.012 260;
    --card: 0.185 0.024 255;
    --card-foreground: 0.92 0.012 260;
    --popover: 0.2 0.026 255;
    --popover-foreground: 0.92 0.012 260;
    --primary: 0.585 0.215 259;
    --primary-foreground: 0.98 0.005 260;
    --secondary: 0.22 0.024 255;
    --secondary-foreground: 0.88 0.015 250;
    --muted: 0.2 0.022 255;
    --muted-foreground: 0.67 0.02 245;
    --accent: 0.585 0.215 259;
    --accent-foreground: 0.98 0.005 260;
    --destructive: 0.62 0.23 25;
    --destructive-foreground: 0.98 0.005 80;
    --border: 0.27 0.025 255;
    --input: 0.13 0.025 260;
    --ring: 0.585 0.215 259;
  }

  * { @apply border-border; }
  html { color-scheme: dark; }

  body {
    @apply bg-background text-foreground;
    font-family: system-ui, sans-serif;
    min-height: 100vh;
  }

  ::-webkit-scrollbar { width: 5px; height: 5px; }
  ::-webkit-scrollbar-track { background: oklch(var(--background)); }
  ::-webkit-scrollbar-thumb { background: oklch(var(--border)); border-radius: 3px; }
  ::-webkit-scrollbar-thumb:hover { background: oklch(var(--primary) / 0.6); }
}

@layer utilities {
  .card-panel {
    background: oklch(var(--card));
    border: 1px solid oklch(var(--border));
    border-radius: var(--radius);
  }
  .section-label {
    font-size: 0.6875rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: oklch(var(--muted-foreground));
  }
  .code-font {
    font-family: "JetBrains Mono", "Courier New", monospace;
  }
}
`;

const FRONTEND_MAIN_TSX = `import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>
);
`;

const FRONTEND_TYPES_TS = `export interface AircraftPreset {
  id: string;
  name: string;
  simObject: string;
  v1: number;
  vr: number;
  v2: number;
  climbRate: number;
  climbSpeed: number;
  cruiseAlt: number;
  cruiseSpeed: number;
  descentRate: number;
  approachSpeed: number;
  landingFlaps: string;
}

export interface RouteInfo {
  departure: string;
  arrival: string;
  alternate: string;
  flightTime: string;
}

export interface TakeoffParams {
  v1: number;
  vr: number;
  v2: number;
  takeoffFlaps: string;
  thrustMode: "TOGA" | "FLEX" | "DERATED";
  initialClimbAlt: number;
}

export interface ClimbParams {
  climbRate: number;
  climbSpeed: number;
  cruiseAlt: number;
  accelAlt: number;
}

export interface CruiseParams {
  cruiseSpeed: number;
  cruiseAlt: number;
  stepClimb: boolean;
}

export interface DescentParams {
  descentRate: number;
  descentSpeed: number;
  todAlt: number;
  transitionAlt: number;
}

export interface ApproachParams {
  approachSpeed: number;
  landingFlaps: string;
  autobrake: string;
  goAroundAlt: number;
  ilsApproach: boolean;
}

export interface FlightPlanState {
  aircraftId: string;
  aircraftName: string;
  simObject: string;
  route: RouteInfo;
  takeoff: TakeoffParams;
  climb: ClimbParams;
  cruise: CruiseParams;
  descent: DescentParams;
  approach: ApproachParams;
}
`;

const FRONTEND_SCRIPT_GENERATOR_TS = `import type { FlightPlanState } from "../types";

export function generateScript(state: FlightPlanState): string {
  const lines: string[] = [];
  const { route, takeoff, climb, cruise, descent, approach } = state;

  lines.push("// =================================================");
  lines.push("// FSXPilot Flight Plan Script");
  lines.push(\`// Generated: \${new Date().toUTCString()}\`);
  if (route.departure || route.arrival) {
    lines.push(\`// Route: \${route.departure || "???"} -> \${route.arrival || "???"}\`);
  }
  if (route.alternate) lines.push(\`// Alternate: \${route.alternate}\`);
  if (route.flightTime) lines.push(\`// Est. Flight Time: \${route.flightTime}\`);
  lines.push(\`// Aircraft: \${state.aircraftName}\`);
  lines.push("// =================================================");
  lines.push("");

  lines.push("// Aircraft Configuration");
  lines.push(\`SET Aircraft=\${state.simObject}\`);
  lines.push(\`SET SimObject=\${state.simObject}\`);
  lines.push("");

  lines.push("// --- TAKEOFF ---");
  lines.push(\`SET Flaps=\${takeoff.takeoffFlaps}\`);
  lines.push(\`SET Throttle=\${takeoff.thrustMode}\`);
  lines.push(\`WAIT Speed=\${takeoff.v1}\`);
  lines.push(\`ROTATE Speed=\${takeoff.vr}\`);
  lines.push("GEAR UP");
  lines.push(\`CLIMB Rate=\${climb.climbRate} Speed=\${takeoff.v2} Alt=\${takeoff.initialClimbAlt}\`);
  lines.push("SET Flaps=0");
  lines.push(\`CLIMB Rate=\${climb.climbRate} Speed=\${climb.climbSpeed} Alt=\${climb.accelAlt}\`);
  lines.push("");

  lines.push("// --- CLIMB TO CRUISE ---");
  lines.push(\`CLIMB Rate=\${climb.climbRate} Speed=\${climb.climbSpeed} Alt=\${climb.cruiseAlt}\`);
  if (cruise.stepClimb) lines.push("// Step climb enabled");
  lines.push("");

  lines.push("// --- CRUISE ---");
  lines.push("SET Throttle=CRUISE");
  lines.push(\`SET Speed=\${cruise.cruiseSpeed}\`);
  lines.push(\`// Maintain FL\${Math.round(cruise.cruiseAlt / 100).toString().padStart(3, "0")} at \${cruise.cruiseSpeed} KIAS\`);
  lines.push("");

  lines.push("// --- DESCENT ---");
  lines.push(\`DESCENT Rate=\${descent.descentRate} Speed=\${descent.descentSpeed} Alt=\${descent.todAlt}\`);
  lines.push(\`// Transition Altitude: \${descent.transitionAlt} ft\`);
  lines.push(\`DESCENT Rate=\${descent.descentRate} Speed=\${approach.approachSpeed} Alt=3000\`);
  lines.push("");

  lines.push("// --- APPROACH & LANDING ---");
  lines.push(\`SET Flaps=\${approach.landingFlaps}\`);
  lines.push("SET Throttle=IDLE");
  lines.push(\`APPROACH Speed=\${approach.approachSpeed} ILS=\${approach.ilsApproach ? "ON" : "OFF"}\`);
  lines.push("LAND");
  lines.push(\`SET Autobrake=\${approach.autobrake}\`);
  lines.push("GEAR DOWN");
  lines.push("");
  lines.push("// END OF FLIGHT PLAN");
  lines.push("END");

  return lines.join("\\n");
}
`;

function generateReadme(): string {
  return `# FSXPilot Flight Plan Generator

A web-based flight plan generator for Microsoft Flight Simulator X (FSX) using the FSXPilot scripting system.

## Features

- **142 aircraft presets** covering all major FSX add-on developers
- Searchable aircraft modal (search by name, manufacturer, or type)
- 5 configurable flight phases: Takeoff, Climb, Cruise, Descent, Approach
- Real-time FSXPilot-compatible script generation
- Copy to clipboard or download as .fpl file
- Dark aviation-themed UI

## Aircraft Categories

- **Airliners**: Airbus A320/A321/A330/A340/A380, Boeing 737/747/757/767/777/787, Concorde, DC-6/8, MD-11/83/88
- **Regional Jets**: Bombardier CRJ 700/900/1000, Embraer 190/195
- **Business Jets**: Phenom 100/300, Citation II/Mustang, PC-24
- **General Aviation**: Cessna 152/172/182/185/188/206/207/208/210/310/337/400, Beechcraft Baron/Bonanza/King Air, Piper PA-28/38, Cirrus SR22, Diamond DA20/40/42/50, Mooney M20M, Maule M7
- **Military Jets**: F-14/15/16/18, F-86, F-4, A-4, A-10, B-1B, B-52H, Eurofighter, Tornado, MiG-21/29, Su-27, Harrier
- **Military Props**: P-51D, Spitfire Mk Ia/Vb/IXc, P-38L, F6F-5, B-25J, C-47, Ford Trimotor
- **Turboprops**: C-130H, DHC-2 Beaver, DHC-6 Twin Otter, Dash 8 Q400, Pilatus PC-6/7/12, An-2
- **Helicopters**: Bell 206B3/212/222B/407/429, Robinson R66, Airbus H125/H145/H160/H225, Schweizer S300CBi, Hughes 500D
- **Heavy**: Antonov An-124/An-225
- **Glider**: DG-808S Competition Sailplane
- **Acrobatic**: Zivko Edge 540, Extra 300S

## Getting Started

### Prerequisites
- Node.js 18+
- pnpm 8+

### Install & Run

\`\`\`bash
cd src/frontend
pnpm install
pnpm dev
\`\`\`

### Build for Production

\`\`\`bash
cd src/frontend
pnpm install
pnpm build
\`\`\`

The built files will be in \`src/frontend/dist/\`. Deploy the \`dist/\` folder to any static hosting (GitHub Pages, Netlify, Vercel, etc.).

## FSXPilot Reference

See the [FSXPilot Manual](http://www.fsxpilot.de/manual/FSXPilotManual.html) for script format documentation.

## License

MIT
`;
}

// ── Public API ─────────────────────────────────────────────────────────────

export function downloadSourceZip(
  presetsContent: string,
  appContent: string,
): void {
  const today = new Date().toISOString().slice(0, 10);
  const filename = `fsxpilot-source-${today}.zip`;

  const files: { name: string; content: string }[] = [
    { name: "README.md", content: generateReadme() },
    { name: "package.json", content: ROOT_PACKAGE_JSON },
    { name: "mops.toml", content: MOPS_TOML },
    { name: "src/backend/main.mo", content: BACKEND_MAIN_MO },
    { name: "src/frontend/package.json", content: FRONTEND_PACKAGE_JSON },
    { name: "src/frontend/vite.config.js", content: FRONTEND_VITE_CONFIG },
    {
      name: "src/frontend/tailwind.config.js",
      content: FRONTEND_TAILWIND_CONFIG,
    },
    { name: "src/frontend/index.html", content: FRONTEND_INDEX_HTML },
    { name: "src/frontend/src/index.css", content: FRONTEND_INDEX_CSS },
    { name: "src/frontend/src/main.tsx", content: FRONTEND_MAIN_TSX },
    { name: "src/frontend/src/types.ts", content: FRONTEND_TYPES_TS },
    {
      name: "src/frontend/src/lib/scriptGenerator.ts",
      content: FRONTEND_SCRIPT_GENERATOR_TS,
    },
    { name: "src/frontend/src/data/presets.ts", content: presetsContent },
    { name: "src/frontend/src/App.tsx", content: appContent },
  ];

  const zipBytes = buildZip(files);
  const blob = new Blob([zipBytes.buffer as ArrayBuffer], {
    type: "application/zip",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
