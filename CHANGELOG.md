# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.0.0] - 2027-01-01

This release adds version 2 of both nodes. Nodes that are already in workflows stay on version 1 and keep their operations, parameters and output, except for the changes listed here.

### Added

- Sumit node, version 2:
  - Requests that Sumit refuses now stop the workflow with the message of Sumit. Sumit reports them with HTTP 200, so they used to look successful.
  - The output is the content of `Data`. Get Many operations return one item per record, with Return All, Limit and filters.
  - Simplify, for customers, documents, payments, payment methods and the company.
  - Customers, documents, payments and folders are selected from a list, or by ID.
- Customer: Get, and Get Many.
- Document: payments for receipts, currency, and a file for expenses.
- Sumit Trigger, version 2, with the events that Sumit supports: created, updated, created or updated, archived and deleted.
- Both nodes can be found by category, and the Sumit node can be used as a tool of an AI agent.
- Automated tests and a CI workflow.

### Fixed

- The credential test now fails for a wrong company ID or API key. It used to pass.
- Sumit Trigger could not be activated, because it called an address that does not exist in the Sumit API.
- Document: Download PDF returns a file, in both versions. It used to return unreadable text.
- Operations that could not work, because fields were missing in the editor or had the wrong name in the request: Customer: Create Remark. Document: Add Expense, Cancel, Get Debt, and Send by document ID. General: Get and Set Next Document Number, and Update Settings. Payment: Charge Customer, and Create Payment Page. Payment Method: Set for Customer. CRM Data: Create Entity, and Update Entity. Company: Create, and Update.
- Document: Create with Send By Email was refused by Sumit.
- The labels of the customer search modes now match what Sumit does. The saved values did not change, so a workflow that used "By ID", "By Company Number" or "By Name" should be checked: Sumit read them as "None", "By Name" and "By Company Number".

### Removed

- User: Login Redirect, in both versions. The Sumit API has no such address, and answers with a redirect to the help center.
- User and User Permission: the role Admin, which Sumit refuses. The roles that Sumit accepts were added.
- Customer Service is available only in version 1, because Sumit does not document it.
- Old working documents that were in the repository.

## [2.2.4] - 2026-08-13

- Paired items, English names for document types, and publishing with provenance.

## [2.2.0] - 2025-12-08

- Added the Sumit Trigger node.

## [2.1.1] - 2025-12-08

- Added the missing requests of ten operations.

## [2.1.0] - 2025-12-08

- Added the resources CRM Schema, CRM Views, Customer Service, Website Permission and Website User.
- Customer: added Get Details URL and Create Remark.

## [2.0.0] - 2025-12-08

- Breaking: the values of the document types match the Sumit API. Check the document type in workflows from version 1.

## [1.0.0] - 2025-12-08

- First release.
