import { beforeEach, describe, expect, it } from "vitest";
import {
  getSalesmanCustomerIds,
  isSalesmanFieldOrder,
} from "@/lib/salesman-isolation";

describe("salesman order & customer isolation", () => {
  const salesmanA = { id: "sm-a", name: "Rahim" };
  const salesmanB = { id: "sm-b", name: "Karim" };

  beforeEach(() => {
    localStorage.clear();
  });

  it("does not show salesman A field order in salesman B orders even for the same shop", () => {
    const customers = [
      { id: "cust-shared", name: "Al Baraka Auto", customer_group: "Dealer", salesman_id: null },
    ];
    const orders = [
      {
        id: "ord-a1",
        order_number: "SO-FLD-1001",
        order_source: "field_marketing",
        customer_id: "cust-shared",
        salesman_id: "sm-a",
        salesman_name: "Rahim",
      },
      {
        id: "ord-b1",
        order_number: "SO-FLD-1002",
        order_source: "field_marketing",
        customer_id: "cust-shared",
        salesman_id: "sm-b",
        salesman_name: "Karim",
      },
    ];

    const aOrders = orders.filter((o) =>
      isSalesmanFieldOrder({ order: o, identity: salesmanA, customers })
    );
    const bOrders = orders.filter((o) =>
      isSalesmanFieldOrder({ order: o, identity: salesmanB, customers })
    );

    expect(aOrders.map((o) => o.id)).toEqual(["ord-a1"]);
    expect(bOrders.map((o) => o.id)).toEqual(["ord-b1"]);
  });

  it("does not let another salesman's field order or unassigned Dealer shop leak into customer portfolio", () => {
    const customers = [
      { id: "cust-a", name: "Shop A", customer_group: "Dealer", salesman_id: "sm-a" },
      { id: "cust-b", name: "Shop B", customer_group: "Dealer", salesman_id: null },
    ];
    const orders = [
      {
        id: "ord-a1",
        order_number: "SO-FLD-2001",
        order_source: "field_marketing",
        customer_id: "cust-a",
        salesman_id: "sm-a",
        salesman_name: "Rahim",
      },
      {
        id: "ord-b1",
        order_number: "SO-FLD-2002",
        order_source: "field_marketing",
        customer_id: "cust-b",
        salesman_id: "sm-b",
        salesman_name: "Karim",
      },
    ];

    const aCustomers = getSalesmanCustomerIds({ identity: salesmanA, customers, orders });
    const bCustomers = getSalesmanCustomerIds({ identity: salesmanB, customers, orders });

    expect(Array.from(aCustomers)).toEqual(["cust-a"]);
    expect(Array.from(bCustomers)).toEqual(["cust-b"]);
  });

  it("never matches by name when salesman_id belongs to a different salesman", () => {
    const customers = [{ id: "cust-1", name: "Shop 1", customer_group: "Retail" }];
    const order = {
      id: "ord-1",
      order_number: "SO-FLD-3001",
      order_source: "field_marketing",
      customer_id: "cust-1",
      salesman_id: "sm-a",
      salesman_name: "Rahim",
    };

    const sameNameDifferentId = { id: "sm-other", name: "Rahim" };
    expect(
      isSalesmanFieldOrder({ order, identity: sameNameDifferentId, customers })
    ).toBe(false);
  });

  it("does not leak unassigned legacy orders to every salesman", () => {
    const customers = [
      { id: "cust-assigned-a", name: "Assigned A", salesman_id: "sm-a" },
      { id: "cust-unassigned", name: "Unassigned", salesman_id: null },
    ];
    const unassignedOrderForAssignedShop = {
      id: "ord-legacy-a",
      order_number: "SO-FLD-4001",
      order_source: "field_marketing",
      customer_id: "cust-assigned-a",
      salesman_id: null,
      salesman_name: null,
    };
    const completelyUnassignedOrder = {
      id: "ord-legacy-none",
      order_number: "SO-FLD-4002",
      order_source: "field_marketing",
      customer_id: "cust-unassigned",
      salesman_id: null,
      salesman_name: null,
    };

    expect(
      isSalesmanFieldOrder({
        order: unassignedOrderForAssignedShop,
        identity: salesmanA,
        customers,
      })
    ).toBe(true);
    expect(
      isSalesmanFieldOrder({
        order: unassignedOrderForAssignedShop,
        identity: salesmanB,
        customers,
      })
    ).toBe(false);
    expect(
      isSalesmanFieldOrder({
        order: completelyUnassignedOrder,
        identity: salesmanA,
        customers,
      })
    ).toBe(false);
    expect(
      isSalesmanFieldOrder({
        order: completelyUnassignedOrder,
        identity: salesmanB,
        customers,
      })
    ).toBe(false);
  });

  it("isolates salesman_orders_cache entries per salesman", () => {
    localStorage.setItem(
      "salesman_orders_cache",
      JSON.stringify({
        "SO-FLD-5001": {
          salesman_id: "sm-a",
          salesman_name: "Rahim",
          customer_id: "cust-a-only",
        },
        "SO-FLD-5002": {
          salesman_id: "sm-b",
          salesman_name: "Karim",
          customer_id: "cust-b-only",
        },
      })
    );

    const aCustomers = getSalesmanCustomerIds({
      identity: salesmanA,
      customers: [],
      orders: [],
    });
    const bCustomers = getSalesmanCustomerIds({
      identity: salesmanB,
      customers: [],
      orders: [],
    });

    expect(Array.from(aCustomers)).toEqual(["cust-a-only"]);
    expect(Array.from(bCustomers)).toEqual(["cust-b-only"]);
  });

  it("excludes non-field-marketing orders", () => {
    const adminOrder = {
      id: "ord-admin",
      order_number: "SO-9001",
      order_source: "admin",
      customer_id: "cust-a",
      salesman_id: "sm-a",
    };

    expect(
      isSalesmanFieldOrder({ order: adminOrder, identity: salesmanA, customers: [] })
    ).toBe(false);
  });

  it("matches phone alias when salesman_id is absent without leaking across salesman_ids", () => {
    const legacyPhoneOrder = {
      id: "ord-phone",
      order_number: "SO-FLD-546909",
      order_source: "field_marketing",
      customer_id: "cust-1",
      salesman_id: null,
      salesman_name: "01791091160",
    };
    const claimedByOtherId = {
      ...legacyPhoneOrder,
      id: "ord-other",
      salesman_id: "sm-other",
    };
    const identityWithPhone = {
      id: "sm-phone",
      name: "Field Rep",
      aliases: ["01791091160"],
    };

    expect(
      isSalesmanFieldOrder({
        order: legacyPhoneOrder,
        identity: identityWithPhone,
        customers: [],
      })
    ).toBe(true);
    expect(
      isSalesmanFieldOrder({
        order: claimedByOtherId,
        identity: identityWithPhone,
        customers: [],
      })
    ).toBe(false);
  });
});
