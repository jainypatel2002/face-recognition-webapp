import React from "react";
import { render, screen } from "@testing-library/react";

import { ScanResultCard } from "@/components/scan/scan-result-card";

describe("ScanResultCard", () => {
  it("renders a match state", () => {
    render(
      <ScanResultCard
        result={{
          success: true,
          error_code: null,
          message: "Scan logged successfully.",
          result_type: "match_found",
          confidence_score: 0.82,
          liveness_score: 0.76,
          reason: null,
          matched_person: {
            id: "1",
            full_name: "Taylor Morgan",
            nickname: null,
            custom_id: null,
            reference_code: null,
            thumbnail_url: null,
          },
          timestamp: "2026-03-11T19:00:00.000Z",
          scan_log_id: "scan-1",
          next_action: "view_person",
          can_add_as_person: false,
          capture_mode: "live_camera",
          capture_saved: true,
          capture_storage_bucket: "scan-captures",
          capture_storage_path: "2026-03-11/scan-1.jpg",
          capture_preview_url: null,
          settings_snapshot: {
            store_scan_captures: true,
            require_live_capture: true,
            quality_checks_enabled: true,
          },
        }}
      />,
    );

    expect(screen.getByText("Match found")).toBeInTheDocument();
    expect(screen.getByText("Taylor Morgan")).toBeInTheDocument();
  });
});
