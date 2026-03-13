import { createDatabaseRouteError } from "@/lib/server/supabase-errors";

describe("createDatabaseRouteError", () => {
  it("maps missing columns to a schema mismatch error", () => {
    const error = createDatabaseRouteError(
      {
        code: "42703",
        message: "column people.created_by does not exist",
      },
      {
        message: "Failed to create the person profile.",
        fallbackCode: "PERSON_CREATE_FAILED",
      },
    );

    expect(error).toMatchObject({
      errorCode: "SCHEMA_MISMATCH",
      status: 500,
      message:
        "Database schema is missing people.created_by. Apply the latest Supabase migrations and retry.",
    });
  });
});
