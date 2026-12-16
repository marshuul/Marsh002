import { contextBridge } from "electron";

// The renderer is a normal web page; the only thing it learns is the platform.
contextBridge.exposeInMainWorld("marsh002", { platform: process.platform });
