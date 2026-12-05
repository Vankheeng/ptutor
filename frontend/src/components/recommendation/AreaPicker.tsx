import { useEffect, useState, type ReactNode } from 'react';
import { MultiSelectDropdown } from '../../pages/common-user/components/MultiSelectDropdown';
import { getAllDistricts, getDistricts, getProvinces } from '../../services/locationApi';
import type { AreaFilter } from '../../services/recommendationApi';
import type { District, Province } from '../../types/api';

interface AreaPickerProps {
  value: AreaFilter | undefined;
  onChange: (value: AreaFilter | undefined) => void;
  areaHint?: ReactNode;
  disabled?: boolean;
}

const NEAR_HOME = 'near-home';

export function AreaPicker({ value, onChange, areaHint, disabled = false }: AreaPickerProps) {
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [districtList, setDistrictList] = useState<{ provinceId: string; districts: District[] } | null>(null);
  const [legacyProvince, setLegacyProvince] = useState<{ districtId: string; provinceId: string } | null>(null);

  const legacyDistrictId = disabled || value?.provinceId ? undefined : value?.districtIds?.[0];
  const inferredProvinceId = legacyProvince?.districtId === legacyDistrictId ? legacyProvince?.provinceId : undefined;
  const provinceId = disabled ? '' : (value?.provinceId ?? inferredProvinceId ?? '');
  const areaSelection = !disabled && value?.scope === null ? NEAR_HOME : provinceId;
  const selected = !disabled && value?.scope === 'DISTRICTS' ? (value.districtIds ?? []) : [];
  const districts = districtList?.provinceId === provinceId ? districtList.districts : null;
  const districtPlaceholder = !provinceId
    ? 'Chọn tỉnh/thành phố trước'
    : districts === null
      ? 'Đang tải quận/huyện…'
      : districts.length === 0
        ? 'Không có quận/huyện để chọn'
        : 'Chọn quận/huyện';

  useEffect(() => {
    let active = true;
    getProvinces()
      .then((loaded) => {
        if (active) setProvinces(loaded);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!legacyDistrictId) return;
    let active = true;
    getAllDistricts()
      .then((loaded) => {
        const district = loaded.find(({ id }) => id === legacyDistrictId);
        if (active && district) setLegacyProvince({ districtId: legacyDistrictId, provinceId: district.provinceId });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [legacyDistrictId]);

  useEffect(() => {
    if (!provinceId) return;
    let active = true;
    getDistricts(provinceId)
      .then((loaded) => {
        if (active) setDistrictList({ provinceId, districts: loaded });
      })
      .catch(() => {
        if (active) setDistrictList({ provinceId, districts: [] });
      });
    return () => {
      active = false;
    };
  }, [provinceId]);

  return (
    <>
      <label className="rec-field rec-location">
        <span>Khu vực {areaHint}</span>
        <select
          value={areaSelection}
          disabled={disabled}
          onChange={(event) => {
            const next = event.target.value;
            if (next === NEAR_HOME) {
              onChange({ scope: null });
              return;
            }
            onChange(next ? { scope: 'PROVINCE', provinceId: next } : undefined);
          }}
        >
          <option value="">Chọn khu vực</option>
          <option value={NEAR_HOME}>Gần nơi tôi ở</option>
          {provinces.map((province) => (
            <option key={province.id} value={province.id}>
              {province.name}
            </option>
          ))}
        </select>
      </label>
      <MultiSelectDropdown
        key={provinceId}
        className="rec-district-field"
        label="Quận/Huyện"
        placeholder={districtPlaceholder}
        options={(districts ?? []).map(({ id, name }) => ({ value: id, label: name }))}
        values={selected}
        onChange={(districtIds) =>
          onChange(
            districtIds.length ? { scope: 'DISTRICTS', provinceId, districtIds } : { scope: 'PROVINCE', provinceId }
          )
        }
        disabled={!districts?.length}
      />
    </>
  );
}
