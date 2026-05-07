import Map "mo:core/Map";
import Iter "mo:core/Iter";

module {
  // Old types (from previous version keyed by Text, no id field)
  type OldFlightPlan = {
    name : Text;
    aircraftType : Text;
    parameters : Text;
    script : Text;
  };

  // New types (keyed by Nat, with id field)
  type NewFlightPlan = {
    id : Nat;
    name : Text;
    aircraftType : Text;
    parameters : Text;
    script : Text;
  };

  type OldActor = {
    flightPlans : Map.Map<Text, OldFlightPlan>;
  };

  type NewActor = {
    flightPlans : Map.Map<Nat, NewFlightPlan>;
    var nextId : Nat;
  };

  public func run(old : OldActor) : NewActor {
    // Assign sequential Nat IDs to old Text-keyed flight plans
    var idx : Nat = 0;
    let newMap = Map.empty<Nat, NewFlightPlan>();
    old.flightPlans.entries().forEach(func((_key, fp)) {
      let id = idx;
      newMap.add(id, { id; name = fp.name; aircraftType = fp.aircraftType; parameters = fp.parameters; script = fp.script });
      idx += 1;
    });
    { flightPlans = newMap; var nextId = idx };
  };
};
