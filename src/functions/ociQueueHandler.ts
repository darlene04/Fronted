import fdk from "@fnproject/fdk";
import { handler } from "./processApplication.function";

fdk.handle(async () => {
  return handler();
});
