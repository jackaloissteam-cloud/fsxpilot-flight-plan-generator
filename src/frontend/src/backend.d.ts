import type { Principal } from "@icp-sdk/core/principal";
export interface Some<T> {
    __kind__: "Some";
    value: T;
}
export interface None {
    __kind__: "None";
}
export type Option<T> = Some<T> | None;
export interface FlightPlan {
    id: bigint;
    script: string;
    name: string;
    parameters: string;
    aircraftType: string;
}
export interface backendInterface {
    createFlightPlan(name: string, aircraftType: string, parameters: string, script: string): Promise<bigint>;
    deleteFlightPlan(id: bigint): Promise<void>;
    getAllFlightPlans(): Promise<Array<FlightPlan>>;
    getFlightPlan(id: bigint): Promise<FlightPlan | null>;
    updateFlightPlan(id: bigint, name: string, aircraftType: string, parameters: string, script: string): Promise<void>;
}
