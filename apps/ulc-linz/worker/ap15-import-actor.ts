import type { AthletesImportMutationService } from "@appbasis/athletes";

type ActorAwareImportService = Omit<AthletesImportMutationService, "createAthlete"> & {
  createAthlete(
    ...args: [...Parameters<AthletesImportMutationService["createAthlete"]>, actorIdentityId?: string]
  ): ReturnType<AthletesImportMutationService["createAthlete"]>;
};

/** Preserve the existing import contract (including partial-row outcomes).
 * Only successful canonical creates write AP15 events in their own transaction.
 * Updates and membership assignments never generate a duplicate person event.
 */
export function withAp15ImportActor(service: ActorAwareImportService, actorIdentityId?: string): AthletesImportMutationService {
  if (actorIdentityId === undefined) return service;
  return {
    createAthlete: (org, input) => service.createAthlete(org, input, actorIdentityId),
    updateAthleteIfUnchanged: (...args) => service.updateAthleteIfUnchanged(...args),
    createAthleteGroupMembership: (...args) => service.createAthleteGroupMembership(...args),
  };
}
