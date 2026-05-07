import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Toaster } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  ChevronRight,
  Copy,
  Download,
  FolderArchive,
  Plane,
  RotateCcw,
  Search,
  User,
  Zap,
} from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import appRaw from "./App?raw";
import { ScriptViewer } from "./components/ScriptViewer";
import { AIRCRAFT_PRESETS, getPresetById } from "./data/presets";
import presetsRaw from "./data/presets?raw";
import { downloadSourceZip } from "./lib/exportSource";
import { generateScript } from "./lib/scriptGenerator";
import type {
  AircraftPreset,
  ApproachParams,
  ClimbParams,
  CruiseParams,
  DescentParams,
  FlightPlanState,
  RouteInfo,
  TakeoffParams,
} from "./types";

const queryClient = new QueryClient();

function buildDefaultState(): FlightPlanState {
  const preset = AIRCRAFT_PRESETS[0];
  return {
    aircraftId: preset.id,
    aircraftName: preset.name,
    simObject: preset.simObject,
    route: {
      departure: "EGLL",
      arrival: "EDDF",
      alternate: "EDDM",
      flightTime: "1h 45m",
    },
    takeoff: {
      v1: preset.v1,
      vr: preset.vr,
      v2: preset.v2,
      takeoffFlaps: "5",
      thrustMode: "TOGA",
      initialClimbAlt: 1500,
    },
    climb: {
      climbRate: preset.climbRate,
      climbSpeed: preset.climbSpeed,
      cruiseAlt: preset.cruiseAlt,
      accelAlt: 3000,
    },
    cruise: {
      cruiseSpeed: preset.cruiseSpeed,
      cruiseAlt: preset.cruiseAlt,
      stepClimb: false,
    },
    descent: {
      descentRate: preset.descentRate,
      descentSpeed: 280,
      todAlt: 10000,
      transitionAlt: 18000,
    },
    approach: {
      approachSpeed: preset.approachSpeed,
      landingFlaps: preset.landingFlaps,
      autobrake: "3",
      goAroundAlt: 2000,
      ilsApproach: true,
    },
  };
}

function applyPreset(
  state: FlightPlanState,
  preset: AircraftPreset,
): FlightPlanState {
  return {
    ...state,
    aircraftId: preset.id,
    aircraftName: preset.name,
    simObject: preset.simObject,
    takeoff: {
      ...state.takeoff,
      v1: preset.v1,
      vr: preset.vr,
      v2: preset.v2,
    },
    climb: {
      ...state.climb,
      climbRate: preset.climbRate,
      climbSpeed: preset.climbSpeed,
      cruiseAlt: preset.cruiseAlt,
    },
    cruise: {
      ...state.cruise,
      cruiseSpeed: preset.cruiseSpeed,
      cruiseAlt: preset.cruiseAlt,
    },
    descent: {
      ...state.descent,
      descentRate: preset.descentRate,
    },
    approach: {
      ...state.approach,
      approachSpeed: preset.approachSpeed,
      landingFlaps: preset.landingFlaps,
    },
  };
}

// ── Small field components ─────────────────────────────────────────────────

function NumField({
  label,
  unit,
  value,
  onChange,
  ocid,
}: {
  label: string;
  unit: string;
  value: number;
  onChange: (v: number) => void;
  ocid: string;
}) {
  return (
    <div className="space-y-1">
      <Label className="section-label">
        {label} <span className="opacity-60">({unit})</span>
      </Label>
      <Input
        type="number"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-8 text-sm bg-input border-[oklch(0.25_0.025_255)] focus-visible:ring-primary/50"
        data-ocid={ocid}
      />
    </div>
  );
}

function SelField({
  label,
  options,
  value,
  onChange,
  ocid,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (v: string) => void;
  ocid: string;
}) {
  return (
    <div className="space-y-1">
      <Label className="section-label">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          className="h-8 text-sm bg-input border-[oklch(0.25_0.025_255)] focus:ring-primary/50"
          data-ocid={ocid}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function ToggleField({
  label,
  desc,
  value,
  onChange,
  ocid,
}: {
  label: string;
  desc?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  ocid: string;
}) {
  return (
    <div className="flex items-center justify-between py-1">
      <div>
        <p className="text-sm text-foreground">{label}</p>
        {desc && <p className="text-xs text-muted-foreground">{desc}</p>}
      </div>
      <Switch
        checked={value}
        onCheckedChange={onChange}
        data-ocid={ocid}
        className="data-[state=checked]:bg-primary"
      />
    </div>
  );
}

// ── Section header icon helper ─────────────────────────────────────────────

const SECTION_ICONS: Record<string, string> = {
  takeoff: "🛫",
  climb: "📈",
  cruise: "✈️",
  descent: "📉",
  approach: "🛬",
};

// ── Main App ───────────────────────────────────────────────────────────────

function FlightPlanApp() {
  const [state, setState] = useState<FlightPlanState>(buildDefaultState);
  const [aircraftModal, setAircraftModal] = useState(false);
  const [aircraftSearch, setAircraftSearch] = useState("");

  const script = useMemo(() => generateScript(state), [state]);

  // ── Updaters ──────────────────────────────────────────────────────────────
  const setRoute = useCallback((patch: Partial<RouteInfo>) => {
    setState((s) => ({ ...s, route: { ...s.route, ...patch } }));
  }, []);
  const setTakeoff = useCallback((patch: Partial<TakeoffParams>) => {
    setState((s) => ({ ...s, takeoff: { ...s.takeoff, ...patch } }));
  }, []);
  const setClimb = useCallback((patch: Partial<ClimbParams>) => {
    setState((s) => ({ ...s, climb: { ...s.climb, ...patch } }));
  }, []);
  const setCruise = useCallback((patch: Partial<CruiseParams>) => {
    setState((s) => ({ ...s, cruise: { ...s.cruise, ...patch } }));
  }, []);
  const setDescent = useCallback((patch: Partial<DescentParams>) => {
    setState((s) => ({ ...s, descent: { ...s.descent, ...patch } }));
  }, []);
  const setApproach = useCallback((patch: Partial<ApproachParams>) => {
    setState((s) => ({ ...s, approach: { ...s.approach, ...patch } }));
  }, []);

  const selectAircraft = (id: string) => {
    const preset = getPresetById(id);
    if (!preset) return;
    setState((s) => applyPreset(s, preset));
    setAircraftModal(false);
    toast.success(`Aircraft changed to ${preset.name}`);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(script);
    toast.success("Script copied to clipboard");
  };

  const handleDownload = () => {
    const blob = new Blob([script], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${state.aircraftName.replace(/\s+/g, "_")}_${state.route.departure || "FPL"}_${state.route.arrival || "DEST"}.fpl`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Flight plan downloaded");
  };

  const handleReset = () => {
    const preset = getPresetById(state.aircraftId);
    if (preset) setState((s) => applyPreset(s, preset));
    toast.success("Parameters reset to preset defaults");
  };

  const handleExport = () => {
    downloadSourceZip(presetsRaw, appRaw);
    toast.success("Source ZIP downloaded — ready for GitHub!");
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* ── Top Navigation ─────────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 border-b border-border bg-[oklch(0.085_0.022_265/0.95)] backdrop-blur-md">
        <div className="max-w-[1400px] mx-auto px-4 h-14 flex items-center gap-6">
          {/* Brand */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 rounded-md bg-primary/20 border border-primary/40 flex items-center justify-center">
              <Plane className="w-4 h-4 text-primary" />
            </div>
            <span className="font-semibold text-sm text-foreground">
              FSXPilot
            </span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors rounded-md hover:bg-white/5"
              data-ocid="nav.profile.button"
            >
              <User className="w-4 h-4" />
              <span className="hidden sm:block">Profile</span>
            </button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 px-3 text-xs border-border/60 text-muted-foreground hover:text-foreground hover:border-primary/50 gap-1.5"
              onClick={handleExport}
              data-ocid="nav.export_source.button"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export Source</span>
            </Button>
            <Button
              size="sm"
              className="bg-primary text-primary-foreground hover:bg-primary/90 h-8 px-3 text-sm"
              onClick={() => toast.info("Create new plan — customize below")}
              data-ocid="nav.create_plan.primary_button"
            >
              <Zap className="w-3.5 h-3.5 mr-1" />
              Create Plan
            </Button>
          </div>
        </div>
      </header>

      {/* ── Hero Heading ───────────────────────────────────────────────── */}
      <div className="text-center py-6 px-4">
        <motion.h1
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="text-2xl md:text-3xl font-bold text-foreground tracking-tight"
        >
          FSXPilot Flight Plan Generator
        </motion.h1>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="text-sm text-muted-foreground mt-1"
        >
          Configure aircraft parameters and generate FSXPilot-compatible scripts
        </motion.p>
      </div>

      {/* ── 3-Column Layout ────────────────────────────────────────────── */}
      <main className="flex-1 max-w-[1400px] mx-auto w-full px-4 pb-8">
        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr_320px] gap-4 items-start">
          {/* ── Left Sidebar ───────────────────────────────────────────── */}
          <div className="space-y-4">
            {/* Aircraft Card */}
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.35 }}
              className="card-panel p-4"
            >
              <p className="section-label mb-3">Aircraft</p>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-md bg-primary/10 border border-primary/20 flex items-center justify-center text-xl shrink-0">
                  ✈️
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground leading-tight">
                    {state.aircraftName}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">
                    {state.simObject}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="w-full mt-3 h-7 text-xs border-border hover:border-primary/50 hover:text-primary"
                onClick={() => setAircraftModal(true)}
                data-ocid="aircraft.open_modal_button"
              >
                Change Aircraft
                <ChevronRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </motion.div>

            {/* Route & Weather Card */}
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.35, delay: 0.05 }}
              className="card-panel p-4 space-y-3"
            >
              <p className="section-label">Route & Weather</p>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="section-label">DEP</Label>
                  <Input
                    value={state.route.departure}
                    onChange={(e) =>
                      setRoute({ departure: e.target.value.toUpperCase() })
                    }
                    placeholder="EGLL"
                    maxLength={4}
                    className="h-8 text-sm bg-input border-[oklch(0.25_0.025_255)] font-mono uppercase"
                    data-ocid="route.departure.input"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="section-label">ARR</Label>
                  <Input
                    value={state.route.arrival}
                    onChange={(e) =>
                      setRoute({ arrival: e.target.value.toUpperCase() })
                    }
                    placeholder="EDDF"
                    maxLength={4}
                    className="h-8 text-sm bg-input border-[oklch(0.25_0.025_255)] font-mono uppercase"
                    data-ocid="route.arrival.input"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="section-label">Alternate</Label>
                <Input
                  value={state.route.alternate}
                  onChange={(e) =>
                    setRoute({ alternate: e.target.value.toUpperCase() })
                  }
                  placeholder="EDDM"
                  maxLength={4}
                  className="h-8 text-sm bg-input border-[oklch(0.25_0.025_255)] font-mono uppercase"
                  data-ocid="route.alternate.input"
                />
              </div>
              <div className="space-y-1">
                <Label className="section-label">Est. Flight Time</Label>
                <Input
                  value={state.route.flightTime}
                  onChange={(e) => setRoute({ flightTime: e.target.value })}
                  placeholder="1h 45m"
                  className="h-8 text-sm bg-input border-[oklch(0.25_0.025_255)]"
                  data-ocid="route.flight_time.input"
                />
              </div>
            </motion.div>
          </div>

          {/* ── Middle Column: Configuration ────────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.08 }}
            className="card-panel overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <p className="text-sm font-semibold text-foreground">
                Configuration Panels
              </p>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1"
                onClick={handleReset}
                data-ocid="config.reset.button"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </Button>
            </div>

            <Accordion
              type="multiple"
              defaultValue={[
                "takeoff",
                "climb",
                "cruise",
                "descent",
                "approach",
              ]}
              className="px-4"
            >
              {/* Section 1: Takeoff & Departure */}
              <AccordionItem value="takeoff" className="border-border">
                <AccordionTrigger
                  className="text-sm font-medium hover:no-underline py-3"
                  data-ocid="config.takeoff.toggle"
                >
                  <span className="flex items-center gap-2">
                    <span>{SECTION_ICONS.takeoff}</span>
                    Takeoff &amp; Departure
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-4">
                    <NumField
                      label="V1"
                      unit="kts"
                      value={state.takeoff.v1}
                      onChange={(v) => setTakeoff({ v1: v })}
                      ocid="takeoff.v1.input"
                    />
                    <NumField
                      label="VR"
                      unit="kts"
                      value={state.takeoff.vr}
                      onChange={(v) => setTakeoff({ vr: v })}
                      ocid="takeoff.vr.input"
                    />
                    <NumField
                      label="V2"
                      unit="kts"
                      value={state.takeoff.v2}
                      onChange={(v) => setTakeoff({ v2: v })}
                      ocid="takeoff.v2.input"
                    />
                    <SelField
                      label="Takeoff Flaps"
                      options={["0", "5", "10", "15", "20"]}
                      value={state.takeoff.takeoffFlaps}
                      onChange={(v) => setTakeoff({ takeoffFlaps: v })}
                      ocid="takeoff.flaps.select"
                    />
                    <SelField
                      label="Thrust Mode"
                      options={["TOGA", "FLEX", "DERATED"]}
                      value={state.takeoff.thrustMode}
                      onChange={(v) =>
                        setTakeoff({
                          thrustMode: v as "TOGA" | "FLEX" | "DERATED",
                        })
                      }
                      ocid="takeoff.thrust.select"
                    />
                    <NumField
                      label="Initial Climb Alt"
                      unit="ft"
                      value={state.takeoff.initialClimbAlt}
                      onChange={(v) => setTakeoff({ initialClimbAlt: v })}
                      ocid="takeoff.initial_climb_alt.input"
                    />
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Section 2: Climb */}
              <AccordionItem value="climb" className="border-border">
                <AccordionTrigger
                  className="text-sm font-medium hover:no-underline py-3"
                  data-ocid="config.climb.toggle"
                >
                  <span className="flex items-center gap-2">
                    <span>{SECTION_ICONS.climb}</span>
                    Climb
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-4">
                    <NumField
                      label="Climb Rate"
                      unit="fpm"
                      value={state.climb.climbRate}
                      onChange={(v) => setClimb({ climbRate: v })}
                      ocid="climb.rate.input"
                    />
                    <NumField
                      label="Climb Speed"
                      unit="KIAS"
                      value={state.climb.climbSpeed}
                      onChange={(v) => setClimb({ climbSpeed: v })}
                      ocid="climb.speed.input"
                    />
                    <NumField
                      label="Cruise FL"
                      unit="ft"
                      value={state.climb.cruiseAlt}
                      onChange={(v) => setClimb({ cruiseAlt: v })}
                      ocid="climb.cruise_alt.input"
                    />
                    <NumField
                      label="Accel Altitude"
                      unit="ft"
                      value={state.climb.accelAlt}
                      onChange={(v) => setClimb({ accelAlt: v })}
                      ocid="climb.accel_alt.input"
                    />
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Section 3: Cruise */}
              <AccordionItem value="cruise" className="border-border">
                <AccordionTrigger
                  className="text-sm font-medium hover:no-underline py-3"
                  data-ocid="config.cruise.toggle"
                >
                  <span className="flex items-center gap-2">
                    <span>{SECTION_ICONS.cruise}</span>
                    Cruise
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-4">
                    <NumField
                      label="Cruise Speed"
                      unit="KIAS"
                      value={state.cruise.cruiseSpeed}
                      onChange={(v) => setCruise({ cruiseSpeed: v })}
                      ocid="cruise.speed.input"
                    />
                    <NumField
                      label="Cruise Altitude"
                      unit="ft"
                      value={state.cruise.cruiseAlt}
                      onChange={(v) => setCruise({ cruiseAlt: v })}
                      ocid="cruise.alt.input"
                    />
                  </div>
                  <div className="pb-4">
                    <ToggleField
                      label="Step Climb"
                      desc="Enable altitude step climbs during cruise"
                      value={state.cruise.stepClimb}
                      onChange={(v) => setCruise({ stepClimb: v })}
                      ocid="cruise.step_climb.switch"
                    />
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Section 4: Descent */}
              <AccordionItem value="descent" className="border-border">
                <AccordionTrigger
                  className="text-sm font-medium hover:no-underline py-3"
                  data-ocid="config.descent.toggle"
                >
                  <span className="flex items-center gap-2">
                    <span>{SECTION_ICONS.descent}</span>
                    Descent
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-4">
                    <NumField
                      label="Descent Rate"
                      unit="fpm"
                      value={state.descent.descentRate}
                      onChange={(v) => setDescent({ descentRate: v })}
                      ocid="descent.rate.input"
                    />
                    <NumField
                      label="Descent Speed"
                      unit="KIAS"
                      value={state.descent.descentSpeed}
                      onChange={(v) => setDescent({ descentSpeed: v })}
                      ocid="descent.speed.input"
                    />
                    <NumField
                      label="Top of Descent"
                      unit="ft"
                      value={state.descent.todAlt}
                      onChange={(v) => setDescent({ todAlt: v })}
                      ocid="descent.tod_alt.input"
                    />
                    <NumField
                      label="Transition Alt"
                      unit="ft"
                      value={state.descent.transitionAlt}
                      onChange={(v) => setDescent({ transitionAlt: v })}
                      ocid="descent.transition_alt.input"
                    />
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Section 5: Approach & Landing */}
              <AccordionItem
                value="approach"
                className="border-border last:border-b-0"
              >
                <AccordionTrigger
                  className="text-sm font-medium hover:no-underline py-3"
                  data-ocid="config.approach.toggle"
                >
                  <span className="flex items-center gap-2">
                    <span>{SECTION_ICONS.approach}</span>
                    Approach &amp; Landing
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-4">
                    <NumField
                      label="Approach Speed"
                      unit="KIAS"
                      value={state.approach.approachSpeed}
                      onChange={(v) => setApproach({ approachSpeed: v })}
                      ocid="approach.speed.input"
                    />
                    <SelField
                      label="Landing Flaps"
                      options={["0", "15", "25", "30", "40", "FULL"]}
                      value={state.approach.landingFlaps}
                      onChange={(v) => setApproach({ landingFlaps: v })}
                      ocid="approach.flaps.select"
                    />
                    <SelField
                      label="Autobrake"
                      options={["OFF", "1", "2", "3", "MAX"]}
                      value={state.approach.autobrake}
                      onChange={(v) => setApproach({ autobrake: v })}
                      ocid="approach.autobrake.select"
                    />
                    <NumField
                      label="Go-Around Alt"
                      unit="ft"
                      value={state.approach.goAroundAlt}
                      onChange={(v) => setApproach({ goAroundAlt: v })}
                      ocid="approach.go_around_alt.input"
                    />
                  </div>
                  <div className="pb-4">
                    <ToggleField
                      label="ILS Approach"
                      desc="Use ILS instrument landing system"
                      value={state.approach.ilsApproach}
                      onChange={(v) => setApproach({ ilsApproach: v })}
                      ocid="approach.ils.switch"
                    />
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </motion.div>

          {/* ── Right Sidebar: Script Preview ───────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.35, delay: 0.12 }}
            className="card-panel flex flex-col"
          >
            {/* Panel header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Script Preview
                </p>
                <p className="text-xs text-muted-foreground">
                  {script.split("\n").length} lines · .fpl
                </p>
              </div>
            </div>

            {/* Code block with line numbers */}
            <ScriptViewer script={script} />

            {/* Action buttons */}
            <div className="p-3 border-t border-border space-y-2 shrink-0">
              <Button
                className="w-full h-8 text-xs bg-primary/15 text-primary border border-primary/30 hover:bg-primary/25 gap-2"
                variant="ghost"
                onClick={handleDownload}
                data-ocid="script.download.primary_button"
              >
                <Download className="w-3.5 h-3.5" />
                Download Script (.fpl)
              </Button>
              <Button
                className="w-full h-8 text-xs gap-2"
                variant="outline"
                onClick={handleCopy}
                data-ocid="script.copy.secondary_button"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy to Clipboard
              </Button>
              <Button
                className="w-full h-8 text-xs gap-2 bg-chart-3/15 text-chart-3 border border-chart-3/30 hover:bg-chart-3/25"
                variant="ghost"
                onClick={() =>
                  toast.info("Connect FSX/P3D to use Execute in SIM")
                }
                data-ocid="script.execute.button"
              >
                <Zap className="w-3.5 h-3.5" />
                Execute in SIM
              </Button>
            </div>
          </motion.div>
        </div>
      </main>

      {/* ── Footer ─────────────────────────────────────────────────────── */}
      <footer className="border-t border-border py-4">
        <div className="max-w-[1400px] mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            &copy; {new Date().getFullYear()} FSXPilot Flight Plan Generator.
            Built with <span className="text-primary">♥</span> using{" "}
            <a
              href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(window.location.hostname)}`}
              target="_blank"
              rel="noreferrer"
              className="text-primary hover:underline"
            >
              caffeine.ai
            </a>
          </p>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <a
              href="http://www.fsxpilot.de/manual/FSXPilotManual.html"
              target="_blank"
              rel="noreferrer"
              className="hover:text-foreground transition-colors"
            >
              FSXPilot Manual
            </a>
            <span>·</span>
            <span>Script format v2.4</span>
          </div>
        </div>
      </footer>

      {/* ── Aircraft Selection Modal ────────────────────────────────────── */}
      <Dialog
        open={aircraftModal}
        onOpenChange={(open) => {
          setAircraftModal(open);
          if (!open) setAircraftSearch("");
        }}
      >
        <DialogContent
          className="sm:max-w-md bg-card border-border"
          data-ocid="aircraft.dialog"
        >
          <DialogHeader>
            <DialogTitle className="text-base">Select Aircraft</DialogTitle>
          </DialogHeader>
          <div className="relative mt-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search aircraft..."
              value={aircraftSearch}
              onChange={(e) => setAircraftSearch(e.target.value)}
              className="pl-9"
              data-ocid="aircraft.search_input"
            />
          </div>
          <ScrollArea className="h-[420px] mt-2">
            <div className="space-y-2 pr-3">
              {AIRCRAFT_PRESETS.filter((p) => {
                const q = aircraftSearch.toLowerCase();
                return (
                  p.name.toLowerCase().includes(q) ||
                  p.simObject.toLowerCase().includes(q)
                );
              }).length === 0 ? (
                <p className="text-center text-sm text-muted-foreground py-8">
                  No aircraft found
                </p>
              ) : (
                AIRCRAFT_PRESETS.filter((p) => {
                  const q = aircraftSearch.toLowerCase();
                  return (
                    p.name.toLowerCase().includes(q) ||
                    p.simObject.toLowerCase().includes(q)
                  );
                }).map((preset, i) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => selectAircraft(preset.id)}
                    className={`w-full flex items-center gap-3 p-3 rounded-md border transition-all text-left ${
                      state.aircraftId === preset.id
                        ? "border-primary/60 bg-primary/10"
                        : "border-border hover:border-border/80 hover:bg-white/5"
                    }`}
                    data-ocid={`aircraft.item.${i + 1}`}
                  >
                    <span className="text-xl">✈️</span>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-foreground">
                        {preset.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        V1 {preset.v1} · VR {preset.vr} · V2 {preset.v2} · CR{" "}
                        {preset.cruiseAlt.toLocaleString()} ft
                      </p>
                    </div>
                    {state.aircraftId === preset.id && (
                      <span className="text-xs text-primary font-medium">
                        Active
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      <Toaster richColors position="top-right" />
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <FlightPlanApp />
    </QueryClientProvider>
  );
}
