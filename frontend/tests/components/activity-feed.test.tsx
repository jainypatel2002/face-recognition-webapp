import React from "react";
import { render, screen } from "@testing-library/react";

import { ActivityFeed } from "@/components/logs/activity-feed";

describe("ActivityFeed", () => {
  it("shows stored scan capture details in the scan log feed", () => {
    render(
      <ActivityFeed
        tab="scans"
        scans={{
          items: [
            {
              id: "scan-1",
              result_type: "no_match",
              confidence_score: 0.42,
              liveness_score: 0.78,
              rejection_reason: "no_match",
              matched_person_id: null,
              matched_person_name: null,
              scanned_by_email: "operator@example.com",
              capture_mode: "live_camera",
              capture_saved: true,
              capture_storage_bucket: "scan-captures",
              capture_storage_path: "2026-03-12/scan-1.jpg",
              capture_preview_url: "https://example.com/scan-1.jpg",
              created_at: "2026-03-12T12:00:00.000Z",
            },
          ],
          total: 1,
          limit: 20,
          offset: 0,
          has_more: false,
        }}
        enrollments={{
          items: [],
          total: 0,
          limit: 20,
          offset: 0,
          has_more: false,
        }}
        onLoadMore={() => undefined}
      />,
    );

    expect(screen.getByText(/Capture stored yes/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open saved capture" })).toBeInTheDocument();
  });
});
