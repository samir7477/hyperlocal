import mongoose from "mongoose";

async function ensureOptionalContactIndex(field) {
  const collection = mongoose.connection.collection("users");
  let indexes = [];
  try {
    indexes = await collection.indexes();
  } catch (error) {
    if (error.code !== 26 && error.codeName !== "NamespaceNotFound") throw error;
  }

  const current = indexes.find((index) =>
    Object.keys(index.key).length === 1 && index.key[field] === 1
  );
  const isCorrect = current?.unique === true &&
    current.partialFilterExpression?.[field]?.$type === "string";
  if (isCorrect) return;
  if (current) await collection.dropIndex(current.name);
  await collection.createIndex(
    { [field]: 1 },
    {
      name: `${field}_1`,
      unique: true,
      partialFilterExpression: { [field]: { $type: "string" } },
    }
  );
}

export async function connectDatabase() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required to start the API.");
  }

  await mongoose.connect(process.env.MONGODB_URI);
  await ensureOptionalContactIndex("email");
  await ensureOptionalContactIndex("phone");
  await mongoose.connection.collection("users").createIndex({ accountStatus: 1 });
  return mongoose.connection;
}
