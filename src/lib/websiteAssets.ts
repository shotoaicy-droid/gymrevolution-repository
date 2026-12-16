import heroGymFloorImg from '../assets/images/hero_gym_floor_1795614767619.jpg';
import facilityInteriorImg from '../assets/images/facility_interior_1795614768565.jpg';
import muscleBuildingFloorImg from '../assets/images/muscle_building_floor_1795623790016.jpg';
import programBoxingImg from '../assets/images/program_boxing_1795614768341.jpg';
import programConditioningImg from '../assets/images/program_conditioning_1795614768488.jpg';
import programStrengthImg from '../assets/images/program_strength_1795614767588.jpg';
import aboutPortraitImg from '../assets/images/regenerated_image_1796311908036.png';
import trainerPortraitImg from '../assets/images/trainer_portrait_1795614768836.jpg';
import yogaStudioImg from '../assets/images/yoga_mobility_studio_1795623788299.jpg';

const LOCAL_ASSET_MAP: Record<string, string> = {
  '/src/assets/images/hero_gym_floor_1795614767619.jpg': heroGymFloorImg,
  '/src/assets/images/facility_interior_1795614768565.jpg': facilityInteriorImg,
  '/src/assets/images/muscle_building_floor_1795623790016.jpg': muscleBuildingFloorImg,
  '/src/assets/images/program_boxing_1795614768341.jpg': programBoxingImg,
  '/src/assets/images/program_conditioning_1795614768488.jpg': programConditioningImg,
  '/src/assets/images/program_strength_1795614767588.jpg': programStrengthImg,
  '/src/assets/images/regenerated_image_1796311908036.png': aboutPortraitImg,
  '/src/assets/images/trainer_portrait_1795614768836.jpg': trainerPortraitImg,
  '/src/assets/images/yoga_mobility_studio_1795623788299.jpg': yogaStudioImg,
};

export function resolveWebsiteAssetUrl(src?: string | null): string {
  if (!src) return '';
  const trimmed = src.trim();
  if (!trimmed) return '';
  return LOCAL_ASSET_MAP[trimmed] || trimmed;
}
