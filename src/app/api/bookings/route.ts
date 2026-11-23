import { NextResponse } from 'next/server';
import { getWorkspaceContext } from '@/lib/workspaceContext';
import { getTenantDb } from '@/lib/tenantDb';

export async function GET() {
  try {
    const workspace = await getWorkspaceContext();
    const tenantDb = getTenantDb(workspace.id);

    const bookings = await tenantDb.bookings.findMany();
    const formatted = bookings.map((b: any) => ({
      ...b,
      createdAt: b.createdAt ? new Date(b.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: b.updatedAt ? new Date(b.updatedAt).toISOString() : new Date().toISOString(),
    }));

    return NextResponse.json({
      success: true,
      workspaceId: workspace.id,
      bookings: formatted,
    });
  } catch (error: any) {
    console.error('API /api/bookings GET error:', error);
    return NextResponse.json({ success: false, error: error?.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const workspace = await getWorkspaceContext();
    const tenantDb = getTenantDb(workspace.id);

    const body = await request.json();

    if (!body.customerName || !body.customerPhone || !body.tourTitle || !body.date) {
      return NextResponse.json(
        { success: false, error: 'Missing required booking parameters' },
        { status: 400 }
      );
    }

    const bookingId = body.id || `BK-${Math.floor(100000 + Math.random() * 900000)}`;
    const totalAmount = Number(body.amount) || 0;
    const is30Adv = body.paymentMode === 'advance_30';
    const isPrepaid = body.paymentMode === 'prepaid';

    const advancePaid = body.advancePaid ?? (is30Adv ? Math.round(totalAmount * 0.3) : isPrepaid ? totalAmount : 0);
    const balanceDue = body.balanceDue ?? (totalAmount - advancePaid);
    const pStatus = body.paymentStatus || (isPrepaid ? 'collected' : is30Adv ? 'partial_paid' : 'pending');

    // Never accept workspace_id from client input; tenantDb enforces workspace.id
    const newBookingData = {
      id: bookingId,
      userId: body.userId || null,
      tourId: body.tourId || 'general',
      tourTitle: body.tourTitle,
      date: body.date,
      guestCount: Number(body.guestCount) || 1,
      customerName: body.customerName,
      customerPhone: body.customerPhone,
      pickupLocation: body.pickupLocation || '',
      specialRequirements: body.specialRequirements || '',
      status: body.status || 'pending',
      paymentMode: body.paymentMode || 'cod',
      paymentStatus: pStatus,
      amount: totalAmount,
      advancePaid,
      balanceDue,
      razorpayOrderId: body.razorpayOrderId || null,
      razorpayPaymentId: body.razorpayPaymentId || null,
      razorpaySignature: body.razorpaySignature || null,
      createdAt: body.createdAt || new Date().toISOString(),
    };

    const saved = await tenantDb.bookings.insert(newBookingData);
    return NextResponse.json({ success: true, workspaceId: workspace.id, booking: saved });
  } catch (error: any) {
    console.error('API /api/bookings POST error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to save booking' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const workspace = await getWorkspaceContext();
    const tenantDb = getTenantDb(workspace.id);

    const body = await request.json();
    const { id, status, paymentMode, paymentStatus, amount, advancePaid, balanceDue, razorpayPaymentId, razorpayOrderId, razorpaySignature } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing booking ID' }, { status: 400 });
    }

    const updateFields: Record<string, any> = {};
    if (status !== undefined) updateFields.status = status;
    if (paymentMode !== undefined) updateFields.paymentMode = paymentMode;
    if (paymentStatus !== undefined) updateFields.paymentStatus = paymentStatus;
    if (amount !== undefined) updateFields.amount = Number(amount);
    if (advancePaid !== undefined) updateFields.advancePaid = Number(advancePaid);
    if (balanceDue !== undefined) updateFields.balanceDue = Number(balanceDue);
    if (razorpayPaymentId !== undefined) updateFields.razorpayPaymentId = razorpayPaymentId;
    if (razorpayOrderId !== undefined) updateFields.razorpayOrderId = razorpayOrderId;
    if (razorpaySignature !== undefined) updateFields.razorpaySignature = razorpaySignature;

    const updated = await tenantDb.bookings.update(id, updateFields);
    return NextResponse.json({ success: true, workspaceId: workspace.id, id, booking: updated });
  } catch (error: any) {
    console.error('API /api/bookings PATCH error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to update booking' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const workspace = await getWorkspaceContext();
    const tenantDb = getTenantDb(workspace.id);

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing booking ID' }, { status: 400 });
    }

    await tenantDb.bookings.delete(id);
    return NextResponse.json({ success: true, workspaceId: workspace.id, id });
  } catch (error: any) {
    console.error('API /api/bookings DELETE error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to delete booking' }, { status: 500 });
  }
}
