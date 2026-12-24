export async function ensurePrimaryDelivery(
  tx: any,
  purchaseOrderId: string,
  options?: { createDefaultBatch?: boolean },
) {
  const order = await tx.purchaseOrder.findUnique({
    where: { id: purchaseOrderId },
    include: { items: true },
  });
  if (!order) return null;

  let delivery = await tx.delivery.findUnique({
    where: { purchaseOrderId_deliveryNumber: { purchaseOrderId, deliveryNumber: 1 } },
  });
  if (!delivery) {
    delivery = await tx.delivery.create({
      data: {
        purchaseOrderId,
        deliveryNumber: 1,
        agentId: order.agentId || null,
      },
    });
  } else if (!delivery.agentId && order.agentId) {
    delivery = await tx.delivery.update({
      where: { id: delivery.id },
      data: { agentId: order.agentId },
    });
  }

  if (options?.createDefaultBatch !== false) {
    const unassigned = await tx.deliveryBatch.findMany({
      where: { purchaseOrderId, deliveryId: null },
    });
    if (unassigned.length) {
      await tx.deliveryBatch.updateMany({
        where: { id: { in: unassigned.map((batch: any) => batch.id) } },
        data: { deliveryId: delivery.id },
      });
    } else {
      const batchCount = await tx.deliveryBatch.count({ where: { deliveryId: delivery.id } });
      if (batchCount === 0 && order.items.length) {
        const max = await tx.deliveryBatch.aggregate({
          where: { purchaseOrderId },
          _max: { batchNumber: true },
        });
        const batchNumber = (max._max.batchNumber || 0) + 1;
        const batch = await tx.deliveryBatch.create({
          data: {
            purchaseOrderId,
            deliveryId: delivery.id,
            agentId: order.agentId || null,
            batchNumber,
            batchDate: new Date(),
            status: 'not_shipped',
            totalItems: order.items.length,
          },
        });
        for (const item of order.items) {
          await tx.batchItem.create({
            data: {
              batchId: batch.id,
              itemId: item.itemId,
              purchaseOrderItemId: item.id,
              decimalNumber: item.decimalNumber,
              name: item.name,
              quantityExpected: item.quantityOrdered,
              quantityReceived: 0,
              status: 'pending',
            },
          });
        }
      }
    }
  }

  return delivery;
}
