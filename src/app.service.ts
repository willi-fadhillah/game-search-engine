import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return 'Mesin Pencari Game Steam sudah aktif!';
  }
}
