import React, { createRef } from "react";
import { Text } from "react-native";
import "@quilted/react-testing/matchers";
import { render } from "@quilted/react-testing";

import { FlashListRef } from "../FlashListRef";
import { FlashList } from "..";

// Every item measures 100px tall, the window 899px, as RecyclerView.test.tsx mocks them.
jest.mock("../recyclerview/utils/measureLayout", () => {
  const originalModule = jest.requireActual(
    "../recyclerview/utils/measureLayout"
  );
  return {
    ...originalModule,
    measureParentSize: jest.fn().mockImplementation(() => ({
      width: 399,
      height: 899,
    })),
    measureFirstChildLayout: jest.fn().mockImplementation(() => ({
      x: 0,
      y: 0,
      width: 399,
      height: 899,
    })),
    measureItemLayout: jest.fn().mockImplementation(() => ({
      x: 0,
      y: 0,
      width: 100,
      height: 100,
    })),
  };
});

const scrollEvent = (root: ReturnType<typeof render>, y: number) => {
  const scrollable = root.findWhere((node: any) => node.props.onScroll);
  if (!scrollable) throw new Error("Could not find scrollable component");
  const onScroll: any = scrollable.prop("onScroll" as never);
  root.act(() => {
    onScroll({
      nativeEvent: {
        contentOffset: { x: 0, y },
        contentSize: { width: 399, height: 10000 },
        layoutMeasurement: { width: 399, height: 899 },
      },
    });
  });
};

const renderList = (length: number, drawDistance?: number) => {
  const data = Array.from({ length }, (_, i) => i);
  const ref = createRef<FlashListRef<number>>();
  const result = render(
    <FlashList
      ref={ref}
      data={data}
      keyExtractor={(item) => String(item)}
      drawDistance={drawDistance}
      renderItem={({ item }) => <Text>{item}</Text>}
    />
  );
  result.act(() => {
    jest.runAllTimers();
  });
  return { data, ref, result };
};

describe("no old state is left after a scroll from code", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  it("keeps the offset of a scrollToIndex when the timer of an older scroll event runs", () => {
    const { ref, result } = renderList(100);
    const scrollToIndex = (index: number) =>
      result.act(() => {
        ref.current?.scrollToIndex({ index });
      });

    scrollToIndex(20);
    result.act(() => jest.advanceTimersByTime(150));
    // The event of the first scroll arrives, and a second scroll starts.
    scrollEvent(result, 2000);
    scrollToIndex(60);
    // At 200ms the timer of the first scroll ends the pause of the second one, then the
    // momentum end timer of the event runs.
    result.act(() => jest.advanceTimersByTime(100));

    expect(ref.current?.getAbsoluteLastScrollOffset()).toBe(6000);
  });

  it("drops the item to hold while offset correction is off", () => {
    // 30 items of 100px, all rendered. Item 10 is first in view at 1050.
    const { data, ref, result } = renderList(30, 5000);
    const scrollTo = jest.fn();
    (ref.current?.getNativeScrollRef() as any).scrollTo = scrollTo;
    scrollEvent(result, 1050);
    result.act(() => jest.runAllTimers());

    // Three items arrive above item 10 while nothing holds it.
    const grown = [0, 1, 2, 100, 101, 102, ...data.slice(3)];
    result.setProps({ maintainVisibleContentPosition: { disabled: true } });
    // Each setProps starts from the first props, so each one says all that differs from them.
    result.setProps({
      data: grown,
      maintainVisibleContentPosition: { disabled: true },
    });
    result.setProps({ data: grown, maintainVisibleContentPosition: {} });

    expect(scrollTo).not.toHaveBeenCalled();
  });
});
