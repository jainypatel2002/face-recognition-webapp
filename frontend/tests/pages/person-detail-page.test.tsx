import React from "react";
import { render, screen, waitFor } from "@testing-library/react";

import PersonDetailPage from "@/app/(protected)/people/[id]/page";

const { replaceMock, apiGetMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  apiGetMock: vi.fn(),
}));

export {};

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "person-1" }),
  useRouter: () => ({
    replace: replaceMock,
  }),
}));

vi.mock("@/components/layout/auth-provider", () => ({
  useAuth: () => ({
    user: {
      id: "user-1",
      role: "admin",
    },
  }),
}));

vi.mock("@/lib/api", () => ({
  apiClient: {
    get: apiGetMock,
    patch: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("PersonDetailPage", () => {
  beforeEach(() => {
    apiGetMock.mockReset();
    apiGetMock.mockImplementation((path: string) => {
      if (path === "/people/person-1") {
        return Promise.resolve({
          id: "person-1",
          full_name: "Jordan Rivera",
          nickname: null,
          custom_id: null,
          reference_code: null,
          status: "active",
          created_at: "2026-03-12T12:00:00.000Z",
          updated_at: "2026-03-12T12:00:00.000Z",
          enrollment_count: 1,
          embedding_count: 1,
          notes: null,
          images: [],
        });
      }

      if (path === "/people/person-1/images") {
        return Promise.resolve({
          items: [
            {
              id: "image-1",
              storage_bucket: "person-enrollments",
              storage_path: "person-1/image-1.jpg",
              width: 640,
              height: 480,
              mime_type: "image/jpeg",
              quality_score: 0.91,
              created_at: "2026-03-12T12:00:00.000Z",
              preview_url: "https://example.com/image-1.jpg",
              is_primary: true,
              embedding_count: 1,
              has_embedding: true,
              source_type: "capture",
            },
          ],
        });
      }

      return Promise.resolve({});
    });
  });

  it("renders saved enrollment images with preview and embedding status", async () => {
    render(<PersonDetailPage />);

    expect(await screen.findByAltText("Enrollment preview")).toBeInTheDocument();
    expect(screen.getByText("Embedding ready")).toBeInTheDocument();
    expect(screen.getByText("Live capture")).toBeInTheDocument();
  });
});
