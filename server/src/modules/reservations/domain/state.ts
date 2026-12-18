import type { ReservationStatus } from "@sharenest/contracts";

export type TransitionActor = "owner" | "borrower" | "system";

const transitions: Record<ReservationStatus, Partial<Record<ReservationStatus, readonly TransitionActor[]>>> = {
  REQUESTED: { APPROVED: ["owner"], REJECTED: ["owner"], CANCELLED: ["borrower"], EXPIRED: ["system"] },
  APPROVED: { CANCELLED: ["owner", "borrower"], CHECKED_OUT: ["owner"], EXPIRED: ["system"] },
  CHECKED_OUT: { RETURN_PENDING: ["borrower"] },
  RETURN_PENDING: { COMPLETED: ["owner"] },
  REJECTED: {}, CANCELLED: {}, EXPIRED: {}, COMPLETED: {},
};

export function canTransition(from: ReservationStatus, to: ReservationStatus, actor: TransitionActor): boolean {
  return transitions[from][to]?.includes(actor) ?? false;
}
