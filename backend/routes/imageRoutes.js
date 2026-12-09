import { Router } from "express";
import { getImage } from "../controllers/reportController.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.get("/:id", asyncHandler(getImage));

export default router;
