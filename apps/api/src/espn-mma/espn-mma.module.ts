import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { IndexNowModule } from "../indexnow/indexnow.module";
import { AdminEspnMmaController } from "./admin-espn-mma.controller";
import { EspnMmaService } from "./espn-mma.service";

@Module({
  imports: [PrismaModule, AuthModule, IndexNowModule],
  controllers: [AdminEspnMmaController],
  providers: [EspnMmaService],
})
export class EspnMmaModule {}
