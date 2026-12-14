# WishHour UI polish

## Audit by page

| Page or area | Findings before the changes |
| --- | --- |
| Shared shell | Desktop and mobile gutters used different sizing rules. Several controls fell below 44 px. Input, panel and heading sizes varied across screens. Navigation lacked an accessible name, and focus visibility depended on the browser default. |
| Home | Calendar and section labels used inconsistent capitalization. The home section used the full timezone name while the calendar used IST. Tight gaps and paragraph widths made the calendar and how-it-works cards harder to scan. |
| Book | Calendar navigation controls were small and the six-column hour grid stayed dense on very narrow screens. The summary used different panel spacing and capitalization. |
| Login | The welcome headline did not identify the action. The form inherited compact fields and inconsistent vertical spacing. |
| Checkout and My bookings | Status was rendered as raw text. The cancel action used a browser confirmation. Sharing and booking content needed the same gutters and field sizes as the rest of the site. |
| Studio, Create, Edit, Guest wish | The Create placeholder referred to an internal phase. The studio and editor used browser confirmations for deletion. Photo controls had small targets. Consent link, optional fields and fetch-error recovery needed clearer presentation. |
| Demo, Live, Memory | Countdown and controls had tight spacing on phone screens. Long names and user text could overflow. The report form lacked an explicit cancel action, and the heart animation duration remained active with reduced motion. |
| Terms | The old copy stated a ten-minute hold. Current reservation migrations specify 20 minutes, subject to the slot start. |
| Admin navigation | Eight destinations wrapped together, lacked tab semantics and arrow-key support, and reset on refresh. There was no grouped navigation, summary or consistent section heading. |
| Admin moderation, Photos, Wishes | Review state blended into labels, actions did not bottom-align, and rejection had no confirmation step. |
| Admin Bookings, Refunds, Reports | Records appeared as text and cards with no searchable table, status filter, sorting, pagination or compact actions. Refunds and hiding a spotlight acted immediately. |
| Admin Pricing and Music | Labels exposed field keys, form actions lacked a shared layout and invalid peak ranges were only caught by the server. Empty music libraries had no message. |
| Admin feedback | Initial loading was plain text, errors lacked an obvious retry path, and action feedback shared the same unstyled status line. |

The account and studio screens have single views in the existing application. Admin is the existing multi-tab screen. Calendar dates and times represent selectable values and retain their button semantics.

## Changes

- Standardized shared gutters, heading sizes on inner pages, control heights and card spacing. Preserved the existing fonts, imagery and brand color values.
- Reused native modal dialogs for booking cancellation, draft deletion, photo removal and destructive admin actions.
- Added an admin sidebar that stays in view on desktop and collapses on smaller screens. Admin tabs support arrow keys, Home, End, browser history and direct query-string links.
- Added client-side search, filters, sorting and pagination for bookings, reports and refunds. Summary totals reflect records in the current response. Confirmed booking value excludes demo records and is not an accounting or payments total.
- Added an admin loading skeleton, status badges, empty states, action toasts and inline pricing validation.
- Updated page titles, form help, terms copy and narrow-screen wrapping. API requests, business rules, authentication, routes and data models are unchanged.
