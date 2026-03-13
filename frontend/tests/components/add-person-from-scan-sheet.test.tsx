import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AddPersonFromScanSheet } from "@/components/scan/add-person-from-scan-sheet";

describe("AddPersonFromScanSheet", () => {
  it("keeps save disabled until the required full name is present", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();

    render(
      <AddPersonFromScanSheet
        open
        previewUrl="blob:preview"
        busy={false}
        errorMessage={null}
        errorRequestId={null}
        errorDetails={null}
        validationErrors={{}}
        duplicateMatch={null}
        duplicatePersonId={null}
        canForceDuplicate={false}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    const saveButton = screen.getByRole("button", { name: "Save person" });
    expect(saveButton).toBeDisabled();

    await user.type(screen.getByLabelText(/Full name/i), "Avery Chen");
    expect(saveButton).toBeEnabled();
  });

  it("offers duplicate actions and forwards the force-save override", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();

    render(
      <AddPersonFromScanSheet
        open
        previewUrl="blob:preview"
        busy={false}
        errorMessage="Possible duplicate detected against Jordan Rivera."
        errorRequestId="req-1"
        errorDetails={null}
        validationErrors={{}}
        duplicateMatch="Jordan Rivera"
        duplicatePersonId="person-7"
        canForceDuplicate
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    await user.type(screen.getByLabelText(/Full name/i), "Avery Chen");

    expect(screen.getByRole("link", { name: "View possible match" })).toHaveAttribute(
      "href",
      "/people/person-7",
    );

    await user.click(screen.getByRole("button", { name: "Force save anyway" }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        full_name: "Avery Chen",
      }),
      {
        forceDuplicate: true,
      },
    );
  });
});
