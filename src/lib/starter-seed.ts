import { attributes, specializations } from "@/db/schema";
import { STARTER_ATTRIBUTES, STARTER_SPECIALIZATIONS } from "@/db/starter-data";
import type { dbWs } from "@/db/client";

type DbTransaction = Parameters<Parameters<typeof dbWs.transaction>[0]>[0];

export async function seedStarterDataForUser(
  tx: DbTransaction,
  userId: string
): Promise<void> {
  const insertedAttrs = await tx
    .insert(attributes)
    .values(
      STARTER_ATTRIBUTES.map((attr) => ({
        userId,
        ...attr,
      }))
    )
    .returning({ id: attributes.id, systemKey: attributes.systemKey });

  const attrMap = new Map(insertedAttrs.map((a) => [a.systemKey, a.id]));

  const specValues = Object.entries(STARTER_SPECIALIZATIONS).flatMap(
    ([attrSystemKey, specs]) =>
      specs.map((spec) => ({
        userId,
        attributeId: attrMap.get(attrSystemKey)!,
        ...spec,
      }))
  );

  if (specValues.length > 0) {
    await tx.insert(specializations).values(specValues);
  }
}
