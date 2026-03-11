import { render, screen } from "@testing-library/react";

import { ScanResultCard } from "@/components/scan/scan-result-card";

describe("ScanResultCard", () => {
  it("renders a match state", () => {
    render(
      <ScanResultCard
        result={{
          result_type: "match_found",
          confidence_score: 0.82,
          liveness_score: 0.76,
          reason: null,
          matched_person: {
            id: "1",
            full_name: "Taylor Morgan",
            nickname: null,
            thumbnail_path: null,
          },
          timestamp: "2026-03-11T19:00:00.000Z",
          scan_log_id: "scan-1",
        }}
      />,
    );

    expect(screen.getByText("Match found")).toBeInTheDocument();
    expect(screen.getByText("Taylor Morgan")).toBeInTheDocument();
  });
});

