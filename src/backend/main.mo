import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Runtime "mo:core/Runtime";
import Migration "migration";

(with migration = Migration.run)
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
