const express = require("express");
const { getProviderStatus } = require("../services/providers");

function createProvidersRouter({ statusLoader = getProviderStatus } = {}) {
  const router = express.Router();

  router.get("/status", async (_req, res, next) => {
    try {
      res.json(await statusLoader());
    } catch (error) {
      next(error);
    }
  });

  return router;
}

module.exports = { createProvidersRouter };
