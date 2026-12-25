import { describe, expect, it } from "vitest";
import {
  BUTTON_TAP_TRANSITION,
  DRAWER_PANEL_TRANSITION,
  ERROR_SUMMARY_TRANSITION,
  MODAL_BACKDROP_TRANSITION,
  MODAL_PANEL_TRANSITION,
  MOTION_DURATION,
  NAV_INDICATOR_TRANSITION,
  PAGE_TRANSITION,
  POPOVER_TRANSITION,
} from "@/shared/ui/motion-presets";
import {
  calculateLoanFinePreview,
  MOCK_ASSET_CATEGORIES,
  MOCK_ASSET_LOANS,
  MOCK_ASSET_POLICY,
  MOCK_ASSETS,
} from "@/features/assets/mock-data";
import {
  calculateInclusiveDays,
  calculateTimeDurationHours,
  MOCK_HR_REQUESTS,
  MOCK_TEAM_LEAVE_CALENDAR,
} from "@/features/requests/mock-data";
import {
  MOCK_APPROVAL_QUEUE,
  MOCK_DELEGATIONS,
} from "@/features/approvals/mock-data";
import { MOCK_NOTIFICATIONS } from "@/features/notifications/mock-data";
import {
  computeTicketSlaStatus,
  MOCK_TICKETS,
} from "@/features/tickets/mock-data";

describe("shared/ui/motion-presets", () => {
  it("keeps all durations strictly within 140–200ms and uses zero-bounce tween transitions", () => {
    for (const duration of Object.values(MOTION_DURATION)) {
      expect(duration).toBeGreaterThanOrEqual(0.14);
      expect(duration).toBeLessThanOrEqual(0.2);
    }

    const transitions = [
      NAV_INDICATOR_TRANSITION,
      PAGE_TRANSITION,
      BUTTON_TAP_TRANSITION,
      MODAL_BACKDROP_TRANSITION,
      MODAL_PANEL_TRANSITION,
      DRAWER_PANEL_TRANSITION,
      POPOVER_TRANSITION,
      ERROR_SUMMARY_TRANSITION,
    ];

    for (const transition of transitions) {
      expect(transition).toHaveProperty("type", "tween");
      if ("duration" in transition && typeof transition.duration === "number") {
        expect(transition.duration).toBeGreaterThanOrEqual(0.14);
        expect(transition.duration).toBeLessThanOrEqual(0.2);
      }
    }
  });
});

describe("features/assets/mock-data", () => {
  const itCategory = MOCK_ASSET_CATEGORIES.find(
    (c) => c.id === "cat-it-scanner",
  );
  const gaCategory = MOCK_ASSET_CATEGORIES.find((c) => c.id === "cat-ops-ga");

  it("returns zero fine when returned on time or inside category grace period", () => {
    const onTime = calculateLoanFinePreview({
      dateDue: "2026-12-25",
      comparisonDate: "2026-12-25",
      policy: MOCK_ASSET_POLICY,
    });
    expect(onTime.lateDays).toBe(0);
    expect(onTime.fineAmount).toBe(0);

    const withinGrace = calculateLoanFinePreview({
      dateDue: "2026-12-24",
      comparisonDate: "2026-12-25",
      policy: MOCK_ASSET_POLICY,
      category: gaCategory, // grace period 1 hari
    });
    expect(withinGrace.rawOverdueDays).toBe(1);
    expect(withinGrace.lateDays).toBe(0);
    expect(withinGrace.fineAmount).toBe(0);
  });

  it("calculates dynamic fine with global default, category override, and fineEnabled flag", () => {
    const defaultRate = calculateLoanFinePreview({
      dateDue: "2026-12-22",
      comparisonDate: "2026-12-25",
      policy: MOCK_ASSET_POLICY,
    });
    expect(defaultRate.lateDays).toBe(3);
    expect(defaultRate.effectiveDailyFine).toBe(10000);
    expect(defaultRate.fineAmount).toBe(30000);

    const overrideRate = calculateLoanFinePreview({
      dateDue: "2026-12-21",
      comparisonDate: "2026-12-25",
      policy: MOCK_ASSET_POLICY,
      category: itCategory, // Rp 25.000/hari
    });
    expect(overrideRate.lateDays).toBe(4);
    expect(overrideRate.effectiveDailyFine).toBe(25000);
    expect(overrideRate.fineAmount).toBe(100000);

    const disabledFine = calculateLoanFinePreview({
      dateDue: "2026-12-21",
      comparisonDate: "2026-12-25",
      policy: { ...MOCK_ASSET_POLICY, fineEnabled: false },
      category: itCategory,
    });
    expect(disabledFine.fineAmount).toBe(0);
  });

  it("contains valid document code formats and non-empty mock lists", () => {
    expect(MOCK_ASSETS.length).toBeGreaterThanOrEqual(5);
    expect(MOCK_ASSET_LOANS.length).toBeGreaterThanOrEqual(4);
    for (const loan of MOCK_ASSET_LOANS) {
      expect(loan.loanNo).toMatch(/^PINJ\/\d{4}\/\d{4}$/);
    }
  });
});

describe("features/requests, approvals, notifications mock helpers", () => {
  it("calculates inclusive leave days and overtime hours accurately", () => {
    expect(calculateInclusiveDays("2026-12-28", "2026-12-29")).toBe(2);
    expect(calculateInclusiveDays("2026-12-30", "2026-12-28")).toBe(0);
    expect(calculateTimeDurationHours("17:00", "20:30")).toBe(3.5);
    expect(calculateTimeDurationHours("20:00", "17:00")).toBe(0);
  });

  it("contains valid REQ document codes and escalation examples", () => {
    expect(MOCK_HR_REQUESTS.length).toBeGreaterThanOrEqual(4);
    expect(MOCK_TEAM_LEAVE_CALENDAR.length).toBeGreaterThanOrEqual(3);
    expect(MOCK_APPROVAL_QUEUE.length).toBeGreaterThanOrEqual(5);
    expect(MOCK_DELEGATIONS.length).toBeGreaterThanOrEqual(1);
    expect(MOCK_NOTIFICATIONS.some((n) => !n.isRead)).toBe(true);

    for (const req of MOCK_HR_REQUESTS) {
      expect(req.requestNo).toMatch(/^REQ\/\d{4}\/\d{4}$/);
    }
    for (const item of MOCK_APPROVAL_QUEUE) {
      expect(item.requestNo).toMatch(/^REQ\/\d{4}\/\d{4}$/);
    }
    expect(MOCK_APPROVAL_QUEUE.some((i) => i.escalatedFromLead)).toBe(true);
    expect(MOCK_APPROVAL_QUEUE.some((i) => i.isNearDeadline)).toBe(true);
  });
});

describe("features/tickets/mock-data", () => {
  it("computes SLA status accurately (on_track, warning, overdue)", () => {
    expect(
      computeTicketSlaStatus({
        createdAt: "2026-12-25T00:00:00.000Z",
        slaDueAt: "2026-12-26T00:00:00.000Z",
        resolvedAt: null,
        closedAt: null,
        status: "open",
        referenceNowIso: "2026-12-25T10:00:00.000Z",
      }),
    ).toBe("on_track");

    expect(
      computeTicketSlaStatus({
        createdAt: "2026-12-25T06:00:00.000Z",
        slaDueAt: "2026-12-25T10:30:00.000Z",
        resolvedAt: null,
        closedAt: null,
        status: "in_progress",
        referenceNowIso: "2026-12-25T10:00:00.000Z",
      }),
    ).toBe("warning");

    expect(
      computeTicketSlaStatus({
        createdAt: "2026-12-23T09:00:00.000Z",
        slaDueAt: "2026-12-24T09:00:00.000Z",
        resolvedAt: null,
        closedAt: null,
        status: "waiting",
        referenceNowIso: "2026-12-25T10:00:00.000Z",
      }),
    ).toBe("overdue");

    expect(
      computeTicketSlaStatus({
        createdAt: "2026-12-23T09:00:00.000Z",
        slaDueAt: "2026-12-26T09:00:00.000Z",
        resolvedAt: "2026-12-24T15:00:00.000Z",
        closedAt: null,
        status: "resolved",
        referenceNowIso: "2026-12-29T10:00:00.000Z",
      }),
    ).toBe("on_track");
  });

  it("contains valid TKT document codes and all three SLA states", () => {
    expect(MOCK_TICKETS.length).toBeGreaterThanOrEqual(4);
    for (const ticket of MOCK_TICKETS) {
      expect(ticket.ticketNo).toMatch(/^TKT\/\d{4}\/\d{4}$/);
    }
    const slaSet = new Set(
      MOCK_TICKETS.map((t) =>
        computeTicketSlaStatus({
          createdAt: t.createdAt,
          slaDueAt: t.slaDueAt,
          resolvedAt: t.resolvedAt,
          closedAt: t.closedAt,
          status: t.status,
        }),
      ),
    );
    expect(slaSet.has("on_track")).toBe(true);
    expect(slaSet.has("warning")).toBe(true);
    expect(slaSet.has("overdue")).toBe(true);
  });
});
