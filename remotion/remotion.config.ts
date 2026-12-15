/**
 * Remotion Studio / CLI configuration.
 *
 * Note: when rendering through the Node APIs (scripts/render_case.mjs) this
 * file does not apply; the renderer script passes options directly.
 */
import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setRspack(true);
Config.setDefaultPremountInSeconds(2);
