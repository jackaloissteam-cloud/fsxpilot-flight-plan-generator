export interface AircraftPreset {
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
