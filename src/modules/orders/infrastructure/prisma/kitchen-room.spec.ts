import {describe,it,expect,vi} from 'vitest';
import {KitchenStore} from './kitchen.store.js';
import {ticketInclude} from './order-shared.js';
import {renderReceipt} from '../../application/order-receipt-pdf.js';
import type {Principal} from '../../../auth/application/auth.service.js';
import type {InventoryPostingEngine} from '../../../inventory/infrastructure/prisma/inventory-posting.engine.js';
import type {PrismaService} from '../../../../infrastructure/database/prisma/prisma.service.js';
import type {RealtimePort} from '../../../realtime/application/ports/realtime.port.js';
import type {ConsumptionStore} from './consumption.store.js';

vi.mock('../../application/order-receipt-pdf.js',async importOriginal=>({
 ...await importOriginal<object>(),renderReceipt:vi.fn().mockResolvedValue(Buffer.from('pdf'))
}));
const actor={id:'barista'} as Principal;

describe('Kitchen tickets say which room the table is in',()=>{
 it('loads the room together with the table number',()=>{
  expect(ticketInclude.orden.select.ocupacionMesa.select.mesa.select)
   .toEqual({numero:true,sala:{select:{nombre:true}}});
 });
 it('prints the room next to the table on the kitchen PDF',async()=>{
  const db={comanda:{findUnique:vi.fn().mockResolvedValue(null)}};
  const store=new KitchenStore(db as unknown as PrismaService,{} as InventoryPostingEngine,
   {} as ConsumptionStore,{} as RealtimePort);
  vi.spyOn(store,'detail').mockResolvedValue({numero:'CO-1',enviadaEn:new Date(),
   comandaLineasComoComanda:[],tambienEntregar:[],
   orden:{numero:'ORD-1',modalidad:'MESA',ocupacionMesa:{mesa:{numero:'2',sala:{nombre:'Coffee'}}}}
  } as never);
  await store.receiptPdf(actor,'ticket-1');
  const fields=vi.mocked(renderReceipt).mock.calls[0][0].fields;
  expect(fields).toContainEqual({label:'Mesa',value:'2',strong:true});
  expect(fields).toContainEqual({label:'Sala',value:'Coffee',strong:true});
 });
});
