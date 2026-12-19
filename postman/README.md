# ShareNest Postman collection

Import [ShareNest.postman_collection.json](ShareNest.postman_collection.json) with Postman's **Import > File** command. The collection uses the Postman Collection v2.1 format and includes all 35 implemented method/path pairs, grouped by feature. It was schema-validated locally; it has **not** been run against MongoDB Atlas.

## Configure a local session

1. Start ShareNest with a disposable local development database. For the built application, set APP_ORIGIN=http://localhost:3000; set the collection's baseUrl and appOrigin to the same value. If the backend accepts Origin http://localhost:5173 for Vite development, set appOrigin to that exact origin while baseUrl remains http://localhost:3000.
2. In the collection's Variables tab, enter demoEmail and demoPassword using a locally seeded account. Keep passwords in local Postman values; never export a collection with populated secrets.
3. Send **Authentication > Login**. Postman stores the HttpOnly sharenest_session cookie in its cookie jar and sends it to subsequent requests for the same baseUrl. Do not add a Bearer token or a manual Cookie header. Confirm **Current session** returns the expected user.
4. For registration/onboarding, use an unused newUserEmail and set demoInviteCode locally; join only with a newly registered user. An existing member correctly receives 409.
5. Set itemId to a listing visible to the signed-in member, or create a listing as an owner. **Create listing** stores its returned ID. To borrow, log in as a different community member and run **Request reservation**, which stores reservationId. Log back in as the owner for approval, then as the borrower for return initiation. Notification list stores the first visible notificationId when present.

The availability and request examples generate dates three and four UTC days ahead, which remain inside the seeded Asia/Kolkata community's booking window. Handover requires the *current community date* to lie inside the approved reservation range, so it cannot be run immediately after that example request. For a same-day handover walkthrough on a disposable database, use an in-window approved seeded reservation or adjust the request's pre-request date script for the community-local current date.

## Execution safety

Use individual requests and choose the appropriate lifecycle branch. **Approve, reject, and cancel are alternatives**, not a sequence. Pause/resume/archive alter listing state. The full Collection Runner is intentionally not a safe linear scenario and should not be run against an Atlas database containing valuable data. Read-only endpoint responses may trigger lazy reservation expiry; use a disposable database for complete workflow exercises.

Every state-changing request includes Origin: {{appOrigin}}, which must exactly match the server's APP_ORIGIN. JSON bodies match the server's strict validation schemas. Assertions check expected status and useful response fields. A 403/409 on an action can be correct when the signed-in role or current state differs from its example prerequisites.
