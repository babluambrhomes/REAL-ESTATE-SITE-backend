import dotenv from "dotenv";

dotenv.config();

import express from "express";
import http from "http";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "path";
import connectMongo from "./config/connectMongo";
import prisma from "./config/prisma";
import { initSocket } from "./config/socket";
import { assertStorageEnv } from "./config/s3";
import { errorHandler } from "./middlewares";
import authRouter from "./modules/auth/auth.route";
import individualRouter from "./modules/individual/individual.route";
import userRouter from "./modules/user/user.route";
import sellerRouter from "./modules/seller/seller.route";
import leadInquiryRouter from "./modules/leadInquiry/leadInquiry.route";
import followUpRouter from "./modules/followUp/followUp.route";
import sellerKycRouter from "./modules/sellerkyc/kyc.route";
import sellerCategoryRouter from "./modules/sellercategory/sellercategory.route";
import organizationRouter from "./modules/organization/organization.route";
import platformRouter from "./modules/platform/platform.route";
import commonFaqRouter from "./modules/commonFaq/commonFaq.route";
import commonFaqPlatformRouter from "./modules/commonFaq/commonFaq.platform.route";
import commonFaqPublicRouter from "./modules/commonFaq/commonFaq.public.route";
import listingRouter from "./modules/listing/listing.route";
import listingCompareRouter from "./modules/listingCompare/listingCompare.route";
import happyCustomerRouter from "./modules/happyCustomer/happyCustomer.route";
import listingFaqRouter from "./modules/listingFaq/listingFaq.route";
import commonQuestionRouter from "./modules/commonQuestion/commonQuestion.route";
import commonQuestionPlatformRouter from "./modules/commonQuestion/commonQuestion.platform.route";
import blogPostRouter from "./modules/blogPost/blogPost.route";
import blogPostPublicRouter from "./modules/blogPost/blogPost.public.route";
import blogPostPlatformRouter from "./modules/blogPost/blogPost.platform.route";
import searchRouter from "./modules/search/search.route";
import locationRouter from "./modules/location/location.route";
import uploadRouter from "./modules/upload/upload.route";
import videoRouter from "./modules/video/video.route";
import supportRouter from "./modules/support/support.route";
import supportPlatformRouter from "./modules/support/support.platform.route";
import monetizationRouter from "./modules/monetization/monetization.route";
import "./workers/email.worker";
import "./workers/followUpReminder.worker";
import "./workers/monetizationExpiry.worker";
import handleWebhookRouter from "./modules/webhook/webhook.route";





const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;



initSocket(server);



app.use(
  cors({
    origin: [
      process.env.PORTAL_URL || 'http://localhost:3001',
      process.env.CLIENT_URL || 'http://localhost:3000',
    ],
    credentials: true,
  })
);

app.use(
  "/api/v1/webhooks",
  express.raw({ type: "application/json" }),
  handleWebhookRouter
);


app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use("/uploads", express.static(path.join(__dirname, "..", "uploads")));

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/individual", individualRouter);
app.use("/api/v1/users", userRouter);
app.use("/api/v1/lead-inquiries", leadInquiryRouter);
app.use("/api/v1/follow-ups", followUpRouter);
app.use("/api/v1/sellers/me/faqs", commonFaqRouter);
app.use("/api/v1/sellers", sellerRouter);
app.use("/api/v1/sellers/me/blog-posts", blogPostRouter);
app.use("/api/v1/sellers/kyc", sellerKycRouter);
app.use("/api/v1/seller-categories", sellerCategoryRouter);
app.use("/api/v1/organizations", organizationRouter);
app.use("/api/v1/platform/blog-posts", blogPostPlatformRouter);
app.use("/api/v1/platform", platformRouter);
app.use("/api/v1/platform/support", supportPlatformRouter);
app.use("/api/v1/platform/faqs", commonFaqPlatformRouter);
app.use("/api/v1/support", supportRouter);
app.use("/api/v1/listings", listingCompareRouter);
app.use("/api/v1/listings", listingRouter);
app.use("/api/v1/listing-faqs", listingFaqRouter);
app.use("/api/v1/happy-customers", happyCustomerRouter);
app.use("/api/v1/faqs", commonFaqPublicRouter);
app.use("/api/v1/platform/common-questions", commonQuestionPlatformRouter);
app.use("/api/v1/common-questions", commonQuestionRouter);
app.use("/api/v1/blog-posts", blogPostPublicRouter);
app.use("/api/v1/search", searchRouter);
app.use("/api/v1/locations", locationRouter);
app.use("/api/v1/uploads", uploadRouter);
app.use("/api/v1/videos", videoRouter);
app.use("/api/v1/monetization", monetizationRouter);

app.get("/health", (req, res) => {
  res.json({ message: "Real Estate API is running fine" });
});

app.use(errorHandler);

const startServer = async () => {
  try {
    assertStorageEnv();

    await prisma.$connect();
    console.log("PostgreSQL Connected via Prisma");

    await connectMongo();
    console.log("MongoDB Connected via Mongoose");

    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();

export default app;

