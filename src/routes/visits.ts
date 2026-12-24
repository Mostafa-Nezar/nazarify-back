import { Router } from "express";
import { recordVisit } from "../controllers/visits";

const router = Router();

router.post("/", recordVisit);

export default router;
