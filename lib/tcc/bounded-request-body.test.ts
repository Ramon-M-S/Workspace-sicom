import { describe, expect, it } from "vitest";
import { readBoundedRequestBody } from "./bounded-request-body";

describe("leitura limitada do corpo HTTP", () => {
  it("interrompe o stream quando os bytes reais excedem o limite", async () => {
    let pulls = 0;
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        if (pulls === 1) controller.enqueue(new Uint8Array(3));
        else if (pulls === 2) controller.enqueue(new Uint8Array(3));
        else controller.enqueue(new Uint8Array(1));
      },
      cancel() {
        cancelled = true;
      },
    });

    await expect(readBoundedRequestBody(body, 5)).rejects.toMatchObject({
      status: 413,
    });
    expect(cancelled).toBe(true);
    expect(pulls).toBe(2);
  });

  it("preserva corpos dentro do limite e valida a configuração do limite", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(Uint8Array.from([1, 2]));
        controller.enqueue(Uint8Array.from([3]));
        controller.close();
      },
    });
    expect(await readBoundedRequestBody(body, 3)).toEqual(
      Uint8Array.from([1, 2, 3]),
    );
    await expect(readBoundedRequestBody(null, -1)).rejects.toBeInstanceOf(
      RangeError,
    );
  });
});
