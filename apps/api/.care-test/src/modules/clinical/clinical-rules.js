"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateClinicalContent = validateClinicalContent;
exports.assertClinicalAction = assertClinicalAction;
const common_1 = require("@nestjs/common");
function validateClinicalContent(dto, signing = false) {
    const primary = dto.diagnoses.filter(d => d.primary);
    if (primary.length > 1)
        throw new common_1.BadRequestException('Only one primary diagnosis is allowed.');
    if (primary.some(d => d.certainty === 'RULED_OUT'))
        throw new common_1.BadRequestException('A ruled-out diagnosis cannot be primary.');
    const keys = new Set();
    for (const d of dto.diagnoses) {
        if (d.system === 'ICD10' && !d.code.trim())
            throw new common_1.BadRequestException('Enter a code for ICD10 diagnoses.');
        if (d.system === 'FREE_TEXT' && d.code.trim())
            throw new common_1.BadRequestException('Free-text diagnoses must have an empty code.');
        const key = d.system === 'ICD10' ? `code:${d.code.trim().toUpperCase()}` : `text:${d.description.trim().toLowerCase()}`;
        if (keys.has(key))
            throw new common_1.BadRequestException('Duplicate diagnosis.');
        keys.add(key);
    }
    if (signing && (!dto.assessment.trim() || !dto.plan.trim()))
        throw new common_1.BadRequestException('Assessment and plan are required before signing.');
    if (signing && dto.diagnoses.some(d => d.certainty !== 'RULED_OUT') && primary.length !== 1)
        throw new common_1.BadRequestException('Select one primary diagnosis before signing.');
}
function assertClinicalAction(status, action, version, expected) {
    if (version !== expected)
        throw new common_1.ConflictException('Clinical record changed. Your draft is preserved; reload the record before retrying.');
    if (action === 'SAVE' && status && status !== 'DRAFT')
        throw new common_1.ConflictException('Signed notes cannot be edited. Use an amendment.');
    if (action === 'SIGN' && status !== 'DRAFT')
        throw new common_1.ConflictException('Only a saved draft can be signed.');
    if (action === 'AMEND' && !['SIGNED', 'AMENDED'].includes(status ?? ''))
        throw new common_1.ConflictException('Only a signed record can be amended.');
    if (action === 'ERROR' && (!status || status === 'ENTERED_IN_ERROR'))
        throw new common_1.ConflictException('This record cannot be marked in error.');
}
