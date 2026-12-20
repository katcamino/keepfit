<?php
declare(strict_types=1);

function habitRouteCatalog(): array
{
    static $catalog;
    return $catalog ??= json_decode(
        file_get_contents(__DIR__ . '/public/assets/habit-catalog.json'),
        true,
        512,
        JSON_THROW_ON_ERROR
    );
}

// Read the validated snapshot so a later catalog edit cannot rename a saved habit.
function trackerHabits(array $route): array
{
    if (!$route['use_tracker']) return [];

    $habits = [];
    foreach ([$route['primary_habit'], ...$route['additional_habits']] as $index => $habit) {
        $id = $habit['id'];
        // A replacement custom habit must not inherit marks for a different text.
        if ($id === 'custom') $id .= '-' . hash('sha256', $habit['label']);
        $habits[] = [
            'id' => 'personal-' . $id,
            'name' => $habit['label'],
            'scored' => $index === 0,
        ];
    }
    return $habits;
}

function validateHabitRoute(array $answers): array
{
    $result = [];
    foreach (habitRouteCatalog() as $season => $goals) {
        $goal = $answers[$season . '_intent'] ?? null;
        $selection = $answers['habit_route'][$season] ?? null;
        if (!is_string($goal) || !isset($goals[$goal]) || !is_array($selection)
            || ($selection['goal'] ?? null) !== $goal) {
            throw new InvalidArgumentException('Выберите привычки для текущей цели каждого сезона.');
        }
        $ids = $selection['ids'] ?? null;
        $primary = $selection['primary'] ?? null;
        $custom = $selection['custom'] ?? '';
        $options = array_column($goals[$goal], null, 'id');
        if (!is_array($ids) || !array_is_list($ids) || count($ids) < 1 || count($ids) > 3) {
            throw new InvalidArgumentException('Выберите от одной до трех привычек.');
        }
        $habits = [];
        foreach ($ids as $id) {
            if (!is_string($id) || !isset($options[$id]) || isset($habits[$id])) {
                throw new InvalidArgumentException('Выберите разные привычки для текущей цели.');
            }
            if ($id === 'custom' && (!is_string($custom) || trim($custom) === '' || mb_strlen($custom) > 250)) {
                throw new InvalidArgumentException('Введите свою привычку (до 250 символов).');
            }
            $habits[$id] = ['id' => $id, 'label' => $id === 'custom' ? trim($custom) : $options[$id]['label']];
        }
        $optOut = isset($habits['no-tracker']);
        if ($optOut ? count($ids) !== 1 || $primary !== null : !is_string($primary) || !isset($habits[$primary])) {
            throw new InvalidArgumentException('Проверьте основную привычку и выбор трекера.');
        }
        $satisfied = str_ends_with($goal, 'satisfied');
        $result[$season] = [
            'goal' => $goal,
            'ids' => $ids,
            'primary' => $primary,
            'custom' => isset($habits['custom']) ? trim($custom) : '',
            'custom_role' => isset($habits['custom']) ? ($primary === 'custom' ? 'primary' : 'additional') : null,
            'primary_habit' => $optOut ? null : $habits[$primary],
            'additional_habits' => $optOut ? [] : array_values(array_filter($habits, fn($habit) => $habit['id'] !== $primary)),
            'intensity' => $satisfied ? null : count($ids),
            'use_tracker' => !$optOut,
        ];
    }
    return $result;
}
