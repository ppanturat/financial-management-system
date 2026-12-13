import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Testing Library does not unmount between tests unless the test globals are on and it can see afterEach.
afterEach(() => cleanup());

// jsdom has no scrollIntoView; ErrorBanner calls it when an error appears.
if (typeof Element !== "undefined") Element.prototype.scrollIntoView = () => {};
