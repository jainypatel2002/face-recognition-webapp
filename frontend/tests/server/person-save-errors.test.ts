import { ApiError } from "@/lib/api";
import { buildPersonSaveError } from "@/lib/person-save-errors";

describe("buildPersonSaveError", () => {
  it("maps custom ID conflicts to a field-level error", () => {
    const error = new ApiError(
      "This custom ID is already in use.",
      409,
      { field: "custom_id" },
      "CUSTOM_ID_DUPLICATE",
      "req-1",
    );

    expect(buildPersonSaveError(error)).toEqual(
      expect.objectContaining({
        message: "Custom ID is already in use.",
        fieldErrors: {
          custom_id: "Custom ID is already in use.",
        },
        requestId: "req-1",
        canForceDuplicate: false,
      }),
    );
  });

  it("maps duplicate detection to force-save state and linked person details", () => {
    const error = new ApiError(
      "Possible duplicate detected against Jordan Rivera.",
      409,
      {
        duplicate_match: "Jordan Rivera",
        duplicate_person_id: "person-7",
      },
      "DUPLICATE_FACE_DETECTED",
      "req-2",
    );

    expect(buildPersonSaveError(error)).toEqual(
      expect.objectContaining({
        message: "Possible duplicate detected against Jordan Rivera.",
        duplicateMatch: "Jordan Rivera",
        duplicatePersonId: "person-7",
        canForceDuplicate: true,
        requestId: "req-2",
      }),
    );
  });

  it("maps schema mismatches to a migration-focused message and includes debug details in test mode", () => {
    const error = new ApiError(
      "Database schema is missing people.created_by. Apply the latest Supabase migrations and retry.",
      500,
      {
        missing_reference: {
          table: "people",
          column: "created_by",
        },
      },
      "SCHEMA_MISMATCH",
      "req-3",
    );

    expect(buildPersonSaveError(error)).toEqual(
      expect.objectContaining({
        message: "The database schema is out of date. Apply the latest Supabase migrations.",
        requestId: "req-3",
        debugDetails: expect.stringContaining("\"created_by\""),
      }),
    );
  });
});
