import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { AdminIframelyController } from "./admin-iframely.controller";
import { IframelyService } from "./iframely.service";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AdminIframelyController],
  providers: [IframelyService],
})
export class IframelyModule {}
