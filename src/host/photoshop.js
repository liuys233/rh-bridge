import {
  captureDocumentPreview,
  getActiveDocumentInfo,
  placeImageFromUrl
} from "./photoshop/service.js";

(function initPixelRunnerHostPhotoshop(global) {
  global.PixelRunnerHost = global.PixelRunnerHost || {};
  global.PixelRunnerHost.photoshop = {
    getActiveDocumentInfo,
    captureDocumentPreview,
    placeImageFromUrl
  };
})(window);
