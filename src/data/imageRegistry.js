// Maps image asset keys from catalog JSON/API entries to bundled Metro assets.
// Remote HTTPS image URLs ({ uri }) and dynamic botanical fallbacks do not require entries here.

export const IMAGE_REGISTRY = {
  'fruits/apples': require('../../assets/fruits/apples.png'),
  'fruits/imported_apples': require('../../assets/fruits/imported_apples.png'),
  'fruits/mangoes': require('../../assets/fruits/mangoes.png'),
  'fruits/green_grapes': require('../../assets/fruits/green_grapes.png'),
  'fruits/bananas': require('../../assets/fruits/bananas.png'),
  'fruits/oranges': require('../../assets/fruits/oranges.png'),
  'fruits/papaya': require('../../assets/fruits/papaya.png'),
  'fruits/watermelon': require('../../assets/fruits/watermelon.png'),
  'fruits/pomegranate': require('../../assets/fruits/pomegranate.png'),
  'fruits/pineapple': require('../../assets/fruits/pineapple.png'),
  'fruits/guava': require('../../assets/fruits/guava.png'),
  'fruits/muskmelon': require('../../assets/fruits/muskmelon.png'),
  'fruits/sweet_lime': require('../../assets/fruits/sweet_lime.png'),
  'fruits/lemon': require('../../assets/fruits/lemon.png'),
  'fruits/chikoo': require('../../assets/fruits/chikoo.png'),
  'fruits/custard_apple': require('../../assets/fruits/custard_apple.png'),
  'fruits/jackfruit': require('../../assets/fruits/jackfruit.png'),
  'fruits/lychee': require('../../assets/fruits/lychee.png'),
  'fruits/coconut': require('../../assets/fruits/coconut.png'),
  'fruits/blueberries': require('../../assets/fruits/blueberries.png'),
  'fruits/strawberries': require('../../assets/fruits/strawberries.png'),
  'fruits/dragon_fruit': require('../../assets/fruits/dragon_fruit.png'),
  'fruits/kiwi': require('../../assets/fruits/kiwi.png'),
  'fruits/avocado': require('../../assets/fruits/avocado.png'),
  'fruits/raspberry': require('../../assets/fruits/raspberry.png'),
  'fruits/blackberry': require('../../assets/fruits/blackberry.png'),
  'fruits/peach': require('../../assets/fruits/peach.png'),
  'fruits/pear': require('../../assets/fruits/pear.png'),
  'fruits/plum': require('../../assets/fruits/plum.png'),
  'fruits/cherries': require('../../assets/fruits/cherries.png'),
  'fruits/fig': require('../../assets/fruits/fig.png'),
  'fruits/almonds': require('../../assets/fruits/almonds.png'),
  'fruits/cashews': require('../../assets/fruits/cashews.png'),
  'fruits/pistachios': require('../../assets/fruits/pistachios.png'),
  'fruits/raisins': require('../../assets/fruits/raisins.png'),
  'fruits/dates': require('../../assets/fruits/dates.png'),
  'fruits/walnuts': require('../../assets/fruits/walnuts.png'),
  'fruits/combo_tropical': require('../../assets/fruits/combo_tropical.png'),
  'fruits/combo_family': require('../../assets/fruits/combo_family.png'),
  'fruits/combo_berry': require('../../assets/fruits/combo_berry.png'),

  'vegetables/tomato': require('../../assets/vegetables/tomato.png'),
  'vegetables/potato': require('../../assets/vegetables/potato.png'),
  'vegetables/onion': require('../../assets/vegetables/onion.png'),
  'vegetables/carrot': require('../../assets/vegetables/carrot.png'),
  'vegetables/brinjal': require('../../assets/vegetables/brinjal.png'),
  'vegetables/cucumber': require('../../assets/vegetables/cucumber.png'),
  'vegetables/green_chilli': require('../../assets/vegetables/green_chilli.png'),
  'vegetables/capsicum': require('../../assets/vegetables/capsicum.png'),
  'vegetables/beans': require('../../assets/vegetables/beans.png'),
  'vegetables/beetroot': require('../../assets/vegetables/beetroot.png'),
  'vegetables/radish': require('../../assets/vegetables/radish.png'),
  'vegetables/sweet_potato': require('../../assets/vegetables/sweet_potato.png'),
  'vegetables/turnip': require('../../assets/vegetables/turnip.png'),
  'vegetables/spinach': require('../../assets/vegetables/spinach.png'),
  'vegetables/coriander': require('../../assets/vegetables/coriander.png'),
  'vegetables/mint': require('../../assets/vegetables/mint.png'),
  'vegetables/curry_leaves': require('../../assets/vegetables/curry_leaves.png'),
  'vegetables/amaranth': require('../../assets/vegetables/amaranth.png'),
  'vegetables/fenugreek': require('../../assets/vegetables/fenugreek.png'),
  'vegetables/cauliflower': require('../../assets/vegetables/cauliflower.png'),
  'vegetables/cabbage': require('../../assets/vegetables/cabbage.png'),
  'vegetables/broccoli': require('../../assets/vegetables/broccoli.png'),
  'vegetables/knol_khol': require('../../assets/vegetables/knol_khol.png'),
  'vegetables/bottle_gourd': require('../../assets/vegetables/bottle_gourd.png'),
  'vegetables/bitter_gourd': require('../../assets/vegetables/bitter_gourd.png'),
  'vegetables/ridge_gourd': require('../../assets/vegetables/ridge_gourd.png'),
  'vegetables/pumpkin': require('../../assets/vegetables/pumpkin.png'),
  'vegetables/drumstick': require('../../assets/vegetables/drumstick.png'),
  'vegetables/okra': require('../../assets/vegetables/okra.png'),
  'vegetables/peas': require('../../assets/vegetables/peas.png'),
  'vegetables/corn': require('../../assets/vegetables/corn.png'),
  'vegetables/zucchini': require('../../assets/vegetables/zucchini.png'),
};

export function resolveImageSource(item) {
  if (!item) return null;
  if (item.imageUrl && typeof item.imageUrl === 'string') {
    return { uri: item.imageUrl };
  }
  if (typeof item.image === 'string') {
    return IMAGE_REGISTRY[item.image] || { uri: item.image };
  }
  if (item.assetKey && IMAGE_REGISTRY[item.assetKey]) {
    return IMAGE_REGISTRY[item.assetKey];
  }
  return item.image || null;
}

export default IMAGE_REGISTRY;
