# Contract Compliance Audit

## Sales Reporting — Additional Client-Requested Functionality

Sales Reporting and PDF Export are additional features requested by Alex during final client acceptance testing.

These features are outside the original contractual scope and require client approval before official production deployment.

### Implementation status

- Admin Sales Reports section under `/admin/reports/sales`.
- Friday-through-Thursday reporting boundaries in `America/New_York`.
- UTC/MongoDB timestamp range queries.
- On-demand server-side landscape PDF export.
- Existing admin cookie authorization protects the export endpoint.
- Historical order-item snapshots are used for product and variant reporting.
- Reporting is attributed by successful payment `paymentDate`, not order creation date.

### Known data limitations

- The existing order model has no payment-refund transaction history. Optional `refundCents`, `refundedAt`, and `refundReference` fields and refund activity support reporting records when those fields are populated.
- Older-refund attribution is available only for orders carrying recorded refund timestamps and cents.
- Tip data is not separately modeled. Additional fees are reported only when the existing order field is present.
- Paid orders missing `amountPaidCents` or `paymentDate` cannot be safely represented as exact financial amounts and are excluded or marked unavailable according to the report calculation.
- Payment processing fees are not included.

### Client approvals required

1. Confirm successful-payment attribution by `paymentDate`.
2. Confirm accounting treatment for cancelled/refunded orders.
3. Confirm optional refund and tip data requirements and source system records.
4. Approve production deployment of the feature.
