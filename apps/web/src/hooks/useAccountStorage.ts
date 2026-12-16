import { useMemo } from "react";
import { createAccountStorage } from "../lib/accountStorage";
import { LOCAL_USER_ID } from "../lib/localUser";

/** Browser storage namespaced to the local user. */
export function useAccountStorage(kind: "local" | "session" = "local") {
  return useMemo(() => createAccountStorage(LOCAL_USER_ID, kind), [kind]);
}
