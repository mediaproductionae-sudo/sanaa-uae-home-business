import {describe,it,expect} from 'vitest';
import {normalizeUaePhone} from './uae-phone';
describe('UAE store phone',()=>{
 it('accepts the UAE mobile prefixes and canonicalizes local/international formats',()=>{for(const prefix of ['50','52','54','55','56','58']){expect(normalizeUaePhone('0'+prefix+'1234567')).toBe('+971'+prefix+'1234567');expect(normalizeUaePhone('00971'+prefix+'1234567')).toBe('+971'+prefix+'1234567')}});
 it('accepts UAE geographic landlines',()=>{for(const prefix of ['2','3','4','6','7','9'])expect(normalizeUaePhone('0'+prefix+'1234567')).toBe('+971'+prefix+'1234567')});
 it('accepts Arabic/Persian digits and formatting',()=>{expect(normalizeUaePhone('٠٥٠ ١٢٣ ٤٥٦٧')).toBe('+971501234567');expect(normalizeUaePhone('۰۵۰۱۲۳۴۵۶۷')).toBe('+971501234567');expect(normalizeUaePhone('+971 (50) 123-4567')).toBe('+971501234567')});
 it('rejects foreign, email, invalid prefix, missing country, and invalid length inputs',()=>{for(const value of ['', 'a@example.com','+966501234567','+12025550123','0511234567','0571234567','050123456','05012345678','971501234567','+9710501234567','0501234567abc','0501234567 ext 12'])expect(normalizeUaePhone(value)).toBeNull()});
});
