export default function databaseId(value) {
  if (typeof value === "string" && !/^[1-9]\d*$/.test(value)) return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}
