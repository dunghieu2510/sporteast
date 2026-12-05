import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { AdminStreamcenterController } from "./admin-streamcenter.controller";
import { StreamcenterService } from "./streamcenter.service";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AdminStreamcenterController],
  providers: [StreamcenterService],
})
export class StreamcenterModule {}
