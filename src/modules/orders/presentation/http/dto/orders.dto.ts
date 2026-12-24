import {ArrayMaxSize,ArrayMinSize,IsArray,IsBoolean,IsEnum,IsInt,IsObject,IsOptional,IsString,Matches,Max,MaxLength,Min,MinLength,ValidateNested} from 'class-validator';
import {Type} from 'class-transformer';
import {PaymentPartDto} from '../../../../payments/presentation/http/dto/payments.dto.js';
const Q=/^(?!0(?:\.0{1,3})?$)(?:0|[1-9]\d{0,13})(?:\.\d{1,3})?$/;
export class ModifierSelectionDto{
 @IsString() modificadorId!:string;
}
export class OrderItemDto{
 @IsString() varianteId!:string;
 @IsString() @Matches(Q) cantidad!:string;
 @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({each:true})
 @Type(()=>ModifierSelectionDto) modificadores?:ModifierSelectionDto[];
 @IsOptional() @IsString() @Matches(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/) descuento?:string;
 @IsOptional() @IsString() @MaxLength(300) notasCocina?:string;
}
export class QuoteOrderDto{
 @IsString() sucursalId!:string;
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({each:true})
 @Type(()=>OrderItemDto) lineas!:OrderItemDto[];
}
export class HistoryQueryDto{
 @IsOptional() @IsInt() @Type(()=>Number) @Min(1) page=1;
 @IsOptional() @IsInt() @Type(()=>Number) @Min(1) @Max(100) limit=30;
}
/** Customer typed while taking the order; created inside the order's own transaction. */
export class NewCustomerDto{
 @IsString() @MinLength(2) @MaxLength(180) nombre!:string;
 @IsOptional() @IsString() @MaxLength(45) telefono?:string;
}
export class CreateOrderDto{
 @IsString() sucursalId!:string;
 @IsEnum(['MESA','MOSTRADOR','PARA_LLEVAR','DELIVERY']) modalidad!:'MESA'|'MOSTRADOR'|'PARA_LLEVAR'|'DELIVERY';
 @IsOptional() @IsEnum(['CAJA','MESERO','QUIOSCO','QR','WEB','TELEFONO','PLATAFORMA'])
 origen?:'CAJA'|'MESERO'|'QUIOSCO'|'QR'|'WEB'|'TELEFONO'|'PLATAFORMA';
 @IsOptional() @IsString() mesaId?:string;
 // Only read when modalidad==='MESA' and mesaId opens a new occupation; ignored if
 // the table is already occupied (its headcount, once set, isn't silently overwritten).
 @IsOptional() @IsInt() @Min(1) @Max(100) personas?:number;
 @IsOptional() @IsString() clienteId?:string;
 // Excluyente con clienteId.
 @IsOptional() @IsObject() @ValidateNested() @Type(()=>NewCustomerDto) clienteNuevo?:NewCustomerDto;
 @IsOptional() @IsString() @MaxLength(500) observaciones?:string;
 // Only read when modalidad==='DELIVERY'; createCoreTx chains the Entrega in the same transaction.
 @IsOptional() @IsString() @MinLength(5) @MaxLength(500) direccionTexto?:string;
 @IsOptional() @IsString() @MaxLength(500) referenciaDireccion?:string;
 @IsOptional() @IsString() @MaxLength(45) telefonoContacto?:string;
 @IsOptional() @IsString() repartidorId?:string;
 // Exigidos por la entrega cuando origen==='PLATAFORMA', y rechazados por ella
 // en cualquier otro origen. Sin reenviarlos no habia forma de crear una orden
 // de plataforma: createCoreTx encadena la Entrega en la misma transaccion, de
 // modo que no queda ningun momento para informar el canal despues.
 @IsOptional() @IsString() canalExternoId?:string;
 @IsOptional() @IsString() @MaxLength(160) referenciaExterna?:string;
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({each:true})
 @Type(()=>OrderItemDto) lineas!:OrderItemDto[];
 @IsOptional() @IsBoolean() enviarCocina?:boolean;
 @IsString() @MinLength(6) @MaxLength(120) claveOperacion!:string;
}
/** Strictly immediate, verified POS payment for non-prepared products. */
export class QuickCheckoutDto extends CreateOrderDto{
 @IsString() turnoId!:string;
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ValidateNested({each:true})
 @Type(()=>PaymentPartDto) pagos!:PaymentPartDto[];
}
export class AddItemsDto{
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({each:true})
 @Type(()=>OrderItemDto) lineas!:OrderItemDto[];
 @IsOptional() @IsBoolean() enviarCocina?:boolean;
 @IsOptional() @IsString() @MaxLength(500) observaciones?:string;
 @IsString() @MinLength(6) @MaxLength(120) claveOperacion!:string;
}
export class EditLineDto{
 @IsOptional() @IsString() @Matches(Q) cantidad?:string;
 @IsOptional() @IsString() @Matches(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/) descuento?:string;
 @IsOptional() @IsString() @MaxLength(300) notasCocina?:string;
 @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({each:true})
 @Type(()=>ModifierSelectionDto) modificadores?:ModifierSelectionDto[];
 @IsString() @MinLength(6) @MaxLength(120) claveOperacion!:string;
}
export class EditOrderDto{
 @IsOptional() @IsString() @MaxLength(500) observaciones?:string;
 @IsOptional() @IsString() clienteId?:string;
 @IsOptional() @IsObject() @ValidateNested() @Type(()=>NewCustomerDto) clienteNuevo?:NewCustomerDto;
 @IsInt() @Type(()=>Number) @Min(1) version!:number;
}
export class ReasonDto{
 @IsString() @MinLength(5) @MaxLength(500) motivo!:string;
}
export class CancelOrderDto extends ReasonDto{
 @IsOptional() @IsEnum(['CORTESIA','MERMA_OPERATIVA','ERROR_OPERATIVO','OTRO'])
 clasificacion?:'CORTESIA'|'MERMA_OPERATIVA'|'ERROR_OPERATIVO'|'OTRO';
}
export class MoveTableDto{
 @IsString() @MinLength(1) mesaId!:string;
}
export class SendDto{
 @IsString() @MinLength(6) @MaxLength(120) claveOperacion!:string;
}
export class OrderListDto{
 @IsString() sucursalId!:string;
 @IsOptional() @IsEnum(['ABIERTA','CERRADA','CANCELADA']) estado?:'ABIERTA'|'CERRADA'|'CANCELADA';
 @IsOptional() @IsEnum(['MESA','MOSTRADOR','PARA_LLEVAR','DELIVERY']) modalidad?:'MESA'|'MOSTRADOR'|'PARA_LLEVAR'|'DELIVERY';
 @IsOptional() @IsString() search?:string;
 @IsOptional() @IsString() clienteId?:string;
 @IsOptional() @IsInt() @Type(()=>Number) @Min(1) page=1;
 @IsOptional() @IsInt() @Type(()=>Number) @Min(1) @Max(100) limit=20;
}
export class BranchQueryDto{
 @IsString() sucursalId!:string;
}
export class RoomDto{
 @IsString() sucursalId!:string;
 @IsString() @MinLength(2) @MaxLength(100) nombre!:string;
}
export class TableDto{
 @IsString() salaId!:string;
 @IsString() @MinLength(1) @MaxLength(20) numero!:string;
 @IsInt() @Min(1) @Max(40) capacidad!:number;
}
export class RoomUpdateDto{
 @IsOptional() @IsString() @MinLength(2) @MaxLength(100) nombre?:string;
 @IsOptional() @IsBoolean() activa?:boolean;
}
export class TableUpdateDto{
 @IsOptional() @IsString() @MinLength(1) @MaxLength(20) numero?:string;
 @IsOptional() @IsInt() @Min(1) @Max(40) capacidad?:number;
 @IsOptional() @IsBoolean() activa?:boolean;
}
export class StationDto{
 @IsString() sucursalId!:string;
 @IsString() @MinLength(2) @MaxLength(100) nombre!:string;
 @IsOptional() @IsString() ubicacionConsumoId?:string;
}
export class StationUpdateDto{
 @IsOptional() @IsString() @MinLength(2) @MaxLength(100) nombre?:string;
 @IsOptional() @IsBoolean() activa?:boolean;
 @IsOptional() @IsString() ubicacionConsumoId?:string;
}
export class RouteDto{
 @IsString() estacionId!:string;
 @IsOptional() @IsString() varianteId?:string;
 @IsOptional() @IsString() categoriaId?:string;
 @IsOptional() @IsInt() @Min(0) @Max(1000) prioridad?:number;
}
export class RouteUpdateDto{
 @IsOptional() @IsString() estacionId?:string;
 @IsOptional() @IsInt() @Min(0) @Max(1000) prioridad?:number;
}
export class KitchenChangesDto{
 @IsString() sucursalId!:string;
 @IsOptional() @IsString() cursor?:string;
 @IsOptional() @IsInt() @Type(()=>Number) @Min(1) @Max(100) limit=50;
}
/** Server-ordered KDS, counts over the entire selected branch/station, not a single page. */
export class KitchenQueueDto extends BranchQueryDto{
 @IsOptional() @IsString() estacionId?:string;
 @IsOptional() @IsEnum(['ACTIVAS','PARA_ENTREGAR','ENTREGADAS','TODAS'])
 vista:'ACTIVAS'|'PARA_ENTREGAR'|'ENTREGADAS'|'TODAS'='ACTIVAS';
 @IsOptional() @IsString() @MaxLength(80) search?:string;
 @IsOptional() @IsInt() @Type(()=>Number) @Min(1) page=1;
 @IsOptional() @IsInt() @Type(()=>Number) @Min(1) @Max(100) limit=30;
}
export class TicketListDto{
 @IsString() sucursalId!:string;
 @IsOptional() @IsString() estacionId?:string;
 @IsOptional() @IsEnum(['PENDIENTE','PREPARANDO','LISTA','CANCELADA'])
 estado?:'PENDIENTE'|'PREPARANDO'|'LISTA'|'CANCELADA';
 @IsOptional() @IsString() @MaxLength(80) search?:string;
 @IsOptional() @IsInt() @Type(()=>Number) @Min(1) page=1;
 @IsOptional() @IsInt() @Type(()=>Number) @Min(1) @Max(100) limit=20;
}
export class KitchenActionDto{
 @IsString() @MinLength(6) @MaxLength(120) claveOperacion!:string;
}
export class StartLineDto{
 @IsOptional() @IsString() @Matches(Q) cantidad?:string;
 @IsString() @MinLength(6) @MaxLength(120) claveOperacion!:string;
}
