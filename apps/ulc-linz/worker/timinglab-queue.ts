import { audience, identifier, validAttempt, type Attempt } from "./timinglab";

// Client contract for the separate HTML. Use sessionStorage in the isolated
// client. Never pass credentials to storage or initiate requests on reconnect.
export interface QueueContext {
  partitionId: string; organizationId: string; groupId: string; athleteIds: readonly string[];
}
export function timingQueue(storage: Pick<Storage,"getItem"|"setItem"|"removeItem">,
  current: () => QueueContext | null) {
  function context() {
    const c = current();
    if (!c || ![c.organizationId,c.groupId,c.partitionId].every(identifier)) throw Error("No active scope");
    return {...c,key:JSON.stringify([audience,c.partitionId,c.organizationId,c.groupId])};
  }
  function allowed(c: QueueContext, a: unknown): a is Attempt {
    return validAttempt(a) && a.organizationId === c.organizationId &&
      a.groupId === c.groupId && c.athleteIds.includes(a.athleteId);
  }
  function read(c: ReturnType<typeof context>) {
    const raw: unknown = JSON.parse(storage.getItem(c.key) ?? "[]");
    if (!Array.isArray(raw)) throw Error("Invalid queue");
    const items = raw.filter((x): x is Attempt => allowed(c,x));
    if (items.length !== raw.length) storage.setItem(c.key,JSON.stringify(items));
    return items;
  }
  return {
    pending: () => read(context()),
    clear: () => storage.removeItem(context().key),
    enqueue(value: Attempt) {
      const c = context();
      if (!allowed(c,value)) throw Error("Not eligible");
      const items = read(c);
      if (items.some(x => x.id === value.id)) throw Error("Duplicate attempt");
      storage.setItem(c.key,JSON.stringify([...items,value]));
    },
    async confirmCompletion(ids: string[], send: (payload: {
      audience: string; confirm: "training-complete"; attempts: Attempt[];
    }) => Promise<{results: {id:string | null;status:string}[]}>) {
      const c = context();
      const attempts = read(c).filter(a => ids.includes(a.id));
      if (!attempts.length || attempts.length > 25 || attempts.length !== ids.length)
        throw Error("Select eligible attempts");
      const payload = {audience,confirm:"training-complete" as const,attempts};
      if (new TextEncoder().encode(JSON.stringify(payload)).length > 262144) throw Error("Reduce selection");
      const response = await send(payload);
      if (context().key !== c.key || response.results.length !== attempts.length ||
          response.results.some((r,i) => r.id !== attempts[i]?.id)) throw Error("Unconfirmed");
      const accepted = response.results.flatMap((r,i) =>
        r.status === "created" || r.status === "duplicate" ? [JSON.stringify(attempts[i])] : []);
      storage.setItem(c.key,JSON.stringify(read(context()).filter(a => !accepted.includes(JSON.stringify(a)))));
      return response;
    },
  };
}
