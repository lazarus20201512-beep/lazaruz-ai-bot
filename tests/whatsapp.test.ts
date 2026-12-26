import { describe, expect, it } from "vitest";
import { readWhatsApp } from "../src/whatsapp";

const text = {
  entry: [
    {
      changes: [
        {
          value: {
            contacts: [{ profile: { name: "Muhammed" }, wa_id: "201205928209" }],
            messages: [{ from: "201205928209", id: "wamid.1", type: "text", text: { body: "سلام" } }],
          },
        },
      ],
    },
  ],
};

describe("readWhatsApp", () => {
  it("reads a text message with the sender name", () => {
    expect(readWhatsApp(text)).toEqual({ from: "201205928209", name: "Muhammed", text: "سلام" });
  });

  it("reads an image with its caption", () => {
    const image = {
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  { from: "2012", type: "image", image: { id: "media-1", mime_type: "image/jpeg", caption: "وصفها" } },
                ],
              },
            },
          ],
        },
      ],
    };
    expect(readWhatsApp(image)).toMatchObject({ mediaId: "media-1", mediaKind: "image", text: "وصفها" });
  });

  it("ignores status callbacks and unknown types", () => {
    expect(readWhatsApp({ entry: [{ changes: [{ value: {} }] }] })).toBeNull();
    const sticker = {
      entry: [{ changes: [{ value: { messages: [{ from: "2012", type: "sticker" }] } }] }],
    };
    expect(readWhatsApp(sticker)).toBeNull();
  });
});
