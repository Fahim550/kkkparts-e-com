import { beforeEach, describe, expect, it } from "vitest";
import {
  detectNewOrders,
  getUnreadNotificationOrders,
  isFieldOrderNotification,
  readNotifiedOrderIds,
  recordNotifiedOrderId,
} from "@/lib/admin-notifications";

describe("admin order notifications", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("does not emit notifications while loading or on initial baseline load", () => {
    const loadingStep = detectNewOrders({
      orders: [],
      knownOrderIds: null,
      isLoading: true,
    });
    expect(loadingStep.nextKnownIds).toBeNull();
    expect(loadingStep.newOrders).toEqual([]);

    const initialOrders = [
      { id: "old-1", order_number: "POS-1001", status: "paid" },
      { id: "old-2", order_number: "SO-FLD-1001", status: "pending" },
    ];
    const initialLoad = detectNewOrders({
      orders: initialOrders,
      knownOrderIds: loadingStep.nextKnownIds,
      isLoading: false,
    });
    expect(initialLoad.newOrders).toEqual([]);
    expect(Array.from(initialLoad.nextKnownIds!)).toEqual(["old-1", "old-2"]);
  });

  it("detects genuinely new salesman orders once and ignores previous orders on subsequent refetches", () => {
    const baseline = detectNewOrders({
      orders: [{ id: "old-1", order_number: "POS-1001", status: "paid" }],
      knownOrderIds: null,
      isLoading: false,
    });

    const newFieldOrder = {
      id: "new-fld-1",
      order_number: "SO-FLD-546909",
      order_source: "field_marketing",
      salesman_name: "01791091160",
      status: "pending",
    };

    // Even if an older POS order sorts at index 0, only the newly arrived order is returned
    const poll1 = detectNewOrders({
      orders: [{ id: "old-1", order_number: "POS-1001", status: "paid" }, newFieldOrder],
      knownOrderIds: baseline.nextKnownIds,
      isLoading: false,
    });
    expect(poll1.newOrders.map((o) => o.id)).toEqual(["new-fld-1"]);

    // Subsequent poll with same orders emits nothing
    const poll2 = detectNewOrders({
      orders: [{ id: "old-1", order_number: "POS-1001", status: "paid" }, newFieldOrder],
      knownOrderIds: poll1.nextKnownIds,
      isLoading: false,
    });
    expect(poll2.newOrders).toEqual([]);
  });

  it("persists notified order IDs in sessionStorage to prevent duplicate toasts across remounts", () => {
    expect(readNotifiedOrderIds().has("ord-546909")).toBe(false);
    recordNotifiedOrderId("ord-546909");
    expect(readNotifiedOrderIds().has("ord-546909")).toBe(true);
  });

  it("includes newly created orders with full ISO timestamps in unread notifications", () => {
    const lastReadTime = new Date("2026-12-13T15:00:00.000Z").getTime();
    const orders = [
      {
        id: "old-pos",
        order_number: "POS-1001",
        status: "paid",
        created_at: "2026-12-13T14:00:00.000Z",
      },
      {
        id: "new-fld",
        order_number: "SO-FLD-546909",
        status: "pending",
        order_source: "field_marketing",
        salesman_name: "01791091160",
        created_at: "2026-12-13T15:48:30.000Z",
      },
      {
        id: "cancelled-fld",
        order_number: "SO-FLD-999999",
        status: "cancelled",
        created_at: "2026-12-13T15:50:00.000Z",
      },
    ];

    const unread = getUnreadNotificationOrders({
      orders,
      readOrderIds: new Set(),
      lastReadTime,
    });

    expect(unread.map((o) => o.id)).toEqual(["new-fld"]);
    expect(isFieldOrderNotification(unread[0])).toBe(true);
  });
});
