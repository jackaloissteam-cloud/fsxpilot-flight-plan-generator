import type { FlightPlanState } from "../types";

export function generateScript(state: FlightPlanState): string {
  const lines: string[] = [];
  const { route, takeoff, climb, cruise, descent, approach } = state;

  // Header comments
  lines.push("// =================================================");
  lines.push("// FSXPilot Flight Plan Script");
  lines.push(`// Generated: ${new Date().toUTCString()}`);
  if (route.departure || route.arrival) {
    lines.push(
      `// Route: ${route.departure || "???"} \u2192 ${route.arrival || "???"}`,
    );
  }
  if (route.alternate) {
    lines.push(`// Alternate: ${route.alternate}`);
  }
  if (route.flightTime) {
    lines.push(`// Est. Flight Time: ${route.flightTime}`);
  }
  lines.push(`// Aircraft: ${state.aircraftName}`);
  lines.push("// =================================================");
  lines.push("");

  // Aircraft configuration
  lines.push("// Aircraft Configuration");
  lines.push(`SET Aircraft=${state.simObject}`);
  lines.push(`SET SimObject=${state.simObject}`);
  lines.push("");

  // Takeoff phase
  lines.push("// --- TAKEOFF ---");
  lines.push(`SET Flaps=${takeoff.takeoffFlaps}`);
  lines.push(`SET Throttle=${takeoff.thrustMode}`);
  lines.push(`WAIT Speed=${takeoff.v1}`);
  lines.push(`ROTATE Speed=${takeoff.vr}`);
  lines.push("GEAR UP");
  lines.push(
    `CLIMB Rate=${climb.climbRate} Speed=${takeoff.v2} Alt=${takeoff.initialClimbAlt}`,
  );
  lines.push("SET Flaps=0");
  lines.push(
    `CLIMB Rate=${climb.climbRate} Speed=${climb.climbSpeed} Alt=${climb.accelAlt}`,
  );
  lines.push("");

  // Climb phase
  lines.push("// --- CLIMB TO CRUISE ---");
  lines.push(
    `CLIMB Rate=${climb.climbRate} Speed=${climb.climbSpeed} Alt=${climb.cruiseAlt}`,
  );
  if (cruise.stepClimb) {
    lines.push("// Step climb enabled -- adjust intermediate levels as needed");
  }
  lines.push("");

  // Cruise phase
  lines.push("// --- CRUISE ---");
  lines.push("SET Throttle=CRUISE");
  lines.push(`SET Speed=${cruise.cruiseSpeed}`);
  lines.push(
    `// Maintain FL${Math.round(cruise.cruiseAlt / 100)
      .toString()
      .padStart(3, "0")} at ${cruise.cruiseSpeed} KIAS`,
  );
  lines.push("");

  // Descent phase
  lines.push("// --- DESCENT ---");
  lines.push(
    `DESCENT Rate=${descent.descentRate} Speed=${descent.descentSpeed} Alt=${descent.todAlt}`,
  );
  lines.push(`// Transition Altitude: ${descent.transitionAlt} ft`);
  lines.push(
    `DESCENT Rate=${descent.descentRate} Speed=${approach.approachSpeed} Alt=3000`,
  );
  lines.push("");

  // Approach & landing phase
  lines.push("// --- APPROACH & LANDING ---");
  lines.push(`SET Flaps=${approach.landingFlaps}`);
  lines.push("SET Throttle=IDLE");
  lines.push(
    `APPROACH Speed=${approach.approachSpeed} ILS=${approach.ilsApproach ? "ON" : "OFF"}`,
  );
  lines.push("LAND");
  lines.push(`SET Autobrake=${approach.autobrake}`);
  lines.push("GEAR DOWN");
  lines.push("");

  lines.push("// END OF FLIGHT PLAN");
  lines.push("END");

  return lines.join("\n");
}
