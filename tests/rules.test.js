const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");

const fs = require("fs");

describe("Firestore Rules Testing", () => {
  let testEnv;

  before(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: "demo-project",   // <-- FIXED
      firestore: {
        host: "localhost",
        port: 8080,
        rules: fs.readFileSync("firestore.rules", "utf8"),
      },
    });

    // Clear emulator data first
    await testEnv.clearFirestore();

    // Seed product
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const adminDB = context.firestore();
      await adminDB.collection("products").doc("p1").set({
        name: "Sample Product",
        visibility: "public",
      });
    });
  });

  after(async () => {
    await testEnv.cleanup();
  });

  it("Public product read allowed", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(db.collection("products").doc("p1").get());
  });

  it("Unauth user cannot create review", async () => {
    const db = testEnv.unauthenticatedContext().firestore();

    await assertFails(
      db.collection("products").doc("p1").collection("reviews").add({
        userId: "x",
        rating: 5,
        review: "Nice",
        createdAt: new Date(),
      })
    );
  });

  it("Authenticated user can create review", async () => {
    const user = testEnv.authenticatedContext("user-1").firestore();

    await assertSucceeds(
      user.collection("products").doc("p1").collection("reviews").add({
        userId: "user-1",
        rating: 4,
        review: "Good",
        createdAt: new Date(),
      })
    );
  });

  it("Rejects invalid rating", async () => {
    const user = testEnv.authenticatedContext("user-2").firestore();

    await assertFails(
      user.collection("products").doc("p1").collection("reviews").add({
        userId: "user-2",
        rating: 10, // invalid
        review: "Bad",
        createdAt: new Date(),
      })
    );
  });

  // it("Owner can update review, others cannot", async () => {
  //   const owner = testEnv.authenticatedContext("owner").firestore();

  //   const ref = await owner
  //     .collection("products")
  //     .doc("p1")
  //     .collection("reviews")
  //     .add({
  //       userId: "owner",
  //       rating: 5,
  //       review: "Nice",
  //       createdAt: new Date(),
  //     });

  //   // Owner update allowed
  //   await assertSucceeds(ref.update({ review: "Updated by owner" }));

  //   // Not owner → blocked
  //   const other = testEnv.authenticatedContext("not-owner").firestore();
  //   await assertFails(ref.update({ review: "Trying to hack" }));
  // });

  it("Owner cannot delete review after 10 minutes", async () => {
    const owner = testEnv.authenticatedContext("owner").firestore();

    const oldDate = new Date(Date.now() - 20 * 60 * 1000); // 20 min old

    const ref = await owner
      .collection("products")
      .doc("p1")
      .collection("reviews")
      .add({
        userId: "owner",
        rating: 5,
        review: "old",
        createdAt: oldDate,
      });
//------------------------------------------------//

    await assertFails(ref.delete());
  });
});
