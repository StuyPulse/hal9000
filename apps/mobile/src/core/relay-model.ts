import { z } from "zod";
import { validateNativeEntry } from "@wildcard/shared/src/native-contracts";
import type { NativeEntry } from "./types";
import {
  validateSignedProof,
  canonicalJson,
  type SignedRelayProof,
} from "@wildcard/shared/src/relay-contract";
export const packetSchema = z
  .object({
    app: z.literal("HAL9000"),
    v: z.literal(1),
    transfer: z.string().uuid(),
    checksum: z.string().regex(/^[a-f0-9]{64}$/),
    index: z.number().int().min(0).max(63),
    count: z.number().int().min(1).max(64),
    chunk: z.string().max(1100),
  })
  .refine((p) => p.index < p.count);
export type RelayPacket = z.infer<typeof packetSchema>;
export function makePackets(snapshot: string, checksum: string, transfer: string): string[] {
  if (snapshot.length > 64000)
    throw Error("Report too large for QR. Keep the local copy and use direct sync.");
  const chunks = snapshot.match(/[\s\S]{1,1000}/g) ?? [];
  return chunks.map((chunk, index) =>
    JSON.stringify({ app: "HAL9000", v: 1, transfer, checksum, index, count: chunks.length, chunk }),
  );
}
export function assemble(packets: RelayPacket[]): string | null {
  if (!packets.length) return null;
  const first = packets[0];
  if (
    packets.some(
      (p) => p.transfer !== first.transfer || p.count !== first.count || p.checksum !== first.checksum,
    )
  )
    throw Error("Do not mix frames from different QR transfers.");
  const parts = new Map<number, string>();
  for (const p of packets) {
    if (parts.has(p.index) && parts.get(p.index) !== p.chunk) throw Error("Conflicting QR frame");
    parts.set(p.index, p.chunk);
  }
  if (parts.size !== first.count) return null;
  return Array.from({ length: first.count }, (_, i) => parts.get(i)!).join("");
}
export function parseRelaySnapshot(snapshot: string): {
  entry: NativeEntry;
  revision: number;
  proof?: SignedRelayProof;
} {
  const raw = JSON.parse(snapshot);
  const revision = z.number().int().positive().parse(raw.revision);
  const entry = validateNativeEntry(raw.entry) as NativeEntry;
  if (entry.status !== "submitted") throw Error("Only submitted local reports can be relayed.");
  const proof = raw.proof ? validateSignedProof(raw.proof) : undefined;
  if (proof && canonicalJson(proof.envelope.entry) !== canonicalJson(entry))
    throw Error("The signed proof does not match this QR report.");
  return { entry, revision, proof };
}
