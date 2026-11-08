import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { AdminTopstreamerController } from "./admin-topstreamer.controller";
import { TopstreamerService } from "./topstreamer.service";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AdminTopstreamerController],
  providers: [TopstreamerService],
})
export class TopstreamerModule {}
