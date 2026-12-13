import { Global, Module } from '@nestjs/common';
import { config } from '../config.js';
import { JsonFileStore } from './json-file.store.js';
import { Store } from './store.js';

@Global()
@Module({
  providers: [{ provide: Store, useFactory: () => new JsonFileStore(config.dataFile) }],
  exports: [Store],
})
export class StoreModule {}
