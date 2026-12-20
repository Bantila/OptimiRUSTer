import { type Values } from "./ui";
export function aim(k: string) {
  const vals: Values = {
    "client.crosshair": "True",
    "crosshair.style": k === "0" ? "1" : k === "3" ? "2" : "0",
    "crosshair.dot_size": ["4", "0", "3", "0", "2", "4"][+k],
    "crosshair.line_length": ["0", "7", "9", "8", "4", "5"][+k],
    "crosshair.line_thickness": ["1", "1", "2", "2", "1", "2"][+k],
    "crosshair.line_gap": ["0", "4", "5", "3", "2", "6"][+k],
    "crosshair.outline": k === "2" ? "True" : "False",
    "crosshair.fill_color": [
      "#74FF65",
      "#FFFFFF",
      "#FFDD34",
      "#F9F9FA",
      "#35FFEE",
      "#FF3948",
    ][+k],
    "crosshair.fill_opacity": "1",
  };
  return vals;
}
